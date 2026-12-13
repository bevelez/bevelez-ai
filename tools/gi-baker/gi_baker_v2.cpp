// gi_baker_v2.cpp — Next-Gen 10-Thread C++20 BVH Multi-Bounce GI v2 Path Tracer
//
// Features:
//   - Backward-compatible with all GIB1 scene files (+ GIB2)
//   - Dual-layer high-res HDR lightmaps (up to 2048x2048+, 5 bounces, 256+ spp):
//       * lightmap_sky.rgbe.gz    : Direct sky hemisphere irradiance (bounce 0)
//       * lightmap_bounce.rgbe.gz : Multi-bounce indirect GI (bounces 1..N: NEE sun, emissive, transmissive)
//       * lightmap_dir_v2.rgba.gz : RG = 2D tangent-space irradiance slope (*0.5+0.5),
//                                   B  = directional confidence,
//                                   A  = crisp short-range hemisphere contact AO (0.02m..1.4m)
//   - Edge-preserving 3-pass A-Trous wavelet denoiser + multi-threaded 12px UV seam dilation
//   - 6-Face 3D Ambient-Cube Volume (volume_cube.bin.gz, magic GIC2, 6 RGBE slabs +X,-X,+Y,-Y,+Z,-Z)
//   - Per-Vertex Baked Contact GI/AO (--contact-in <verts.bin> -> contact_ao.bin.gz, magic GIV2)
//
// Build (Apple Silicon / arm64):
//   clang++ -O3 -march=native -std=c++20 -pthread gi_baker_v2.cpp -lz -o gi_baker_v2

#include <algorithm>
#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <limits>
#include <string>
#include <thread>
#include <vector>
#include <zlib.h>

namespace fs = std::filesystem;

namespace gi2 {

static constexpr float kPi = 3.14159265358979323846f;
static constexpr float kInvPi = 1.0f / kPi;
static constexpr float kTwoPi = 2.0f * kPi;

static constexpr uint32_t FLAG_CAST_SHADOW      = 1u << 0;
static constexpr uint32_t FLAG_RECEIVE_LIGHTMAP = 1u << 1;
static constexpr uint32_t FLAG_DOUBLE_SIDED     = 1u << 2;
static constexpr uint32_t FLAG_TRANSMISSIVE     = 1u << 3;

static constexpr float kContactAoMinDist = 0.02f;
static constexpr float kContactAoMaxDist = 1.40f;
static constexpr float kVertAoMinDist    = 0.015f;
static constexpr float kVertAoMaxDist    = 1.50f;

// ============================================================================
// Binary Format Structs (Little-Endian, Packed)
// ============================================================================
#pragma pack(push, 1)
struct SceneHeader {
    char     magic[4];         // 'G','I','B','1' (or 'G','I','B','2')
    uint32_t version;          // 1 or 2
    uint32_t triCount;
    uint32_t lmWidth;
    uint32_t lmHeight;
    uint32_t lmSamples;
    uint32_t maxBounces;
    uint32_t probeDims[3];
    uint32_t probeSamples;
    float    probeMin[3];
    float    probeMax[3];
    float    sunDir[3];        // unit vector TOWARD sun
    float    sunRadiance[3];   // linear HDR direct sun irradiance RGB
    float    skyZenith[3];     // linear HDR sky zenith radiance RGB
    float    skyHorizon[3];    // linear HDR sky horizon radiance RGB
    float    skyGround[3];     // linear HDR ground bounce radiance RGB
    float    sunAngularRadius; // radians (e.g. 0.025)
};
static_assert(sizeof(SceneHeader) == 132, "SceneHeader must be 132 bytes");

struct TriRecord {
    float    v0[3], v1[3], v2[3];
    float    n0[3], n1[3], n2[3];
    float    uv0[2], uv1[2], uv2[2];
    float    albedo[3];
    float    emissive[3];
    uint32_t flags;
};
static_assert(sizeof(TriRecord) == 124, "TriRecord must be 124 bytes");

struct CubeVolumeHeader {
    char     magic[4];         // 'G','I','C','2'
    uint32_t version;          // 2
    uint32_t dimX;
    uint32_t dimY;
    uint32_t dimZ;
    float    probeMin[3];
    float    probeMax[3];
    uint32_t encoding;         // 2 = 6 consecutive Ward RGBE slabs (+X,-X,+Y,-Y,+Z,-Z)
};
static_assert(sizeof(CubeVolumeHeader) == 48, "CubeVolumeHeader must be 48 bytes");

struct ContactVertInput {
    float px, py, pz;
    float nx, ny, nz;
};
static_assert(sizeof(ContactVertInput) == 24, "ContactVertInput must be 24 bytes");

struct ContactAOHeader {
    char     magic[4];         // 'G','I','V','2'
    uint32_t version;          // 2
    uint32_t count;
    uint32_t reserved;         // 0
};
static_assert(sizeof(ContactAOHeader) == 16, "ContactAOHeader must be 16 bytes");
#pragma pack(pop)

// ============================================================================
// Vector Math
// ============================================================================
struct Vec2 {
    float x = 0.0f, y = 0.0f;
    constexpr Vec2() = default;
    constexpr Vec2(float x_, float y_) : x(x_), y(y_) {}
    Vec2 operator+(const Vec2& o) const { return {x + o.x, y + o.y}; }
    Vec2 operator-(const Vec2& o) const { return {x - o.x, y - o.y}; }
    Vec2 operator*(float s) const { return {x * s, y * s}; }
};

struct Vec3 {
    float x = 0.0f, y = 0.0f, z = 0.0f;
    constexpr Vec3() = default;
    constexpr Vec3(float s) : x(s), y(s), z(s) {}
    constexpr Vec3(float x_, float y_, float z_) : x(x_), y(y_), z(z_) {}
    explicit Vec3(const float a[3]) : x(a[0]), y(a[1]), z(a[2]) {}

    float operator[](int i) const { return i == 0 ? x : (i == 1 ? y : z); }
    float& operator[](int i) { return i == 0 ? x : (i == 1 ? y : z); }

    Vec3 operator+(const Vec3& o) const { return {x + o.x, y + o.y, z + o.z}; }
    Vec3 operator-(const Vec3& o) const { return {x - o.x, y - o.y, z - o.z}; }
    Vec3 operator*(const Vec3& o) const { return {x * o.x, y * o.y, z * o.z}; }
    Vec3 operator*(float s) const { return {x * s, y * s, z * s}; }
    Vec3 operator/(float s) const { float inv = 1.0f / s; return {x * inv, y * inv, z * inv}; }
    Vec3 operator-() const { return {-x, -y, -z}; }

    Vec3& operator+=(const Vec3& o) { x += o.x; y += o.y; z += o.z; return *this; }
    Vec3& operator*=(const Vec3& o) { x *= o.x; y *= o.y; z *= o.z; return *this; }
    Vec3& operator*=(float s) { x *= s; y *= s; z *= s; return *this; }
};

inline Vec3 operator*(float s, const Vec3& v) { return {v.x * s, v.y * s, v.z * s}; }
inline float dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 cross(const Vec3& a, const Vec3& b) {
    return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x};
}
inline float lengthSq(const Vec3& v) { return dot(v, v); }
inline float length(const Vec3& v) { return std::sqrt(lengthSq(v)); }
inline Vec3 normalize(const Vec3& v) {
    float l = length(v);
    return (l > 1e-12f) ? (v / l) : Vec3(0.0f, 1.0f, 0.0f);
}
inline Vec3 minV(const Vec3& a, const Vec3& b) {
    return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)};
}
inline Vec3 maxV(const Vec3& a, const Vec3& b) {
    return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)};
}
inline Vec3 clampV(const Vec3& v, float lo, float hi) {
    return {std::clamp(v.x, lo, hi), std::clamp(v.y, lo, hi), std::clamp(v.z, lo, hi)};
}
inline Vec3 mixV(const Vec3& a, const Vec3& b, float t) {
    return a * (1.0f - t) + b * t;
}
inline float luma(const Vec3& c) {
    return 0.2126f * c.x + 0.7152f * c.y + 0.0722f * c.z;
}
inline float maxComp(const Vec3& v) {
    return std::max(v.x, std::max(v.y, v.z));
}
inline bool isFiniteV(const Vec3& v) {
    return std::isfinite(v.x) && std::isfinite(v.y) && std::isfinite(v.z);
}
inline Vec3 sanitizeNonNeg(const Vec3& v) {
    return {
        (std::isfinite(v.x) && v.x > 0.0f) ? v.x : 0.0f,
        (std::isfinite(v.y) && v.y > 0.0f) ? v.y : 0.0f,
        (std::isfinite(v.z) && v.z > 0.0f) ? v.z : 0.0f
    };
}
inline float smoothstep01(float t) {
    float c = std::clamp(t, 0.0f, 1.0f);
    return c * c * (3.0f - 2.0f * c);
}
inline float frac(float x) {
    return x - std::floor(x);
}

// Deterministic world-space tangent frame matching GLSL `buildTangentBasis(N)` identically
inline void buildWorldTangentBasis(const Vec3& n, Vec3& t, Vec3& b) {
    Vec3 refUp = (std::abs(n.y) < 0.995f) ? Vec3(0.0f, 1.0f, 0.0f) : Vec3(1.0f, 0.0f, 0.0f);
    t = normalize(cross(refUp, n));
    b = cross(n, t);
}

// Duff et al. 2017 branchless orthonormal basis for hemisphere/cone sampling
inline void buildONB(const Vec3& n, Vec3& t, Vec3& b) {
    float sign = std::copysign(1.0f, n.z);
    float a = -1.0f / (sign + n.z);
    float bb = n.x * n.y * a;
    t = Vec3(1.0f + sign * n.x * n.x * a, sign * bb, -sign * n.x);
    b = Vec3(bb, sign + n.y * n.y * a, -n.y);
}

// ============================================================================
// PCG32 Fast Deterministic PRNG & Stratified Sampling
// ============================================================================
struct RNG {
    uint64_t state;
    uint64_t inc;

    explicit RNG(uint64_t seed = 0x853c49e6748fea9bULL, uint64_t seq = 0xda3e39cb94b95bdbULL) {
        state = 0;
        inc = (seq << 1u) | 1u;
        nextU32();
        state += seed;
        nextU32();
    }

    inline uint32_t nextU32() {
        uint64_t oldstate = state;
        state = oldstate * 6364136223846793005ULL + inc;
        uint32_t xorshifted = static_cast<uint32_t>(((oldstate >> 18u) ^ oldstate) >> 27u);
        uint32_t rot = static_cast<uint32_t>(oldstate >> 59u);
        return (xorshifted >> rot) | (xorshifted << ((-rot) & 31u));
    }

    inline float nextFloat() {
        return static_cast<float>(nextU32() >> 8) * (1.0f / 16777216.0f);
    }
};

inline Vec3 sampleCosineHemisphere(float u1, float u2, const Vec3& n) {
    float r = std::sqrt(std::max(0.0f, u1));
    float phi = kTwoPi * u2;
    float lx = r * std::cos(phi);
    float ly = r * std::sin(phi);
    float lz = std::sqrt(std::max(0.0f, 1.0f - u1));
    Vec3 t, b;
    buildONB(n, t, b);
    return normalize(t * lx + b * ly + n * lz);
}

inline Vec3 sampleCone(float u1, float u2, const Vec3& axis, float halfAngleRad) {
    if (halfAngleRad <= 1e-5f) return axis;
    float cosMax = std::cos(halfAngleRad);
    float cosTheta = (1.0f - u1) + u1 * cosMax;
    float sinTheta = std::sqrt(std::max(0.0f, 1.0f - cosTheta * cosTheta));
    float phi = kTwoPi * u2;
    Vec3 t, b;
    buildONB(axis, t, b);
    return normalize(t * (std::cos(phi) * sinTheta) + b * (std::sin(phi) * sinTheta) + axis * cosTheta);
}

inline Vec3 fibonacciSphere(uint32_t i, uint32_t n, float rotPhi, float jitterZ) {
    static constexpr float kGoldenAngle = 2.39996322972865332f;
    float y = 1.0f - (2.0f * (static_cast<float>(i) + jitterZ) / static_cast<float>(n));
    y = std::clamp(y, -1.0f, 1.0f);
    float r = std::sqrt(std::max(0.0f, 1.0f - y * y));
    float theta = kGoldenAngle * static_cast<float>(i) + rotPhi;
    return Vec3(std::cos(theta) * r, y, std::sin(theta) * r);
}

// ============================================================================
// Ward RGBE Encoding (lossless shared-exponent HDR in 4 bytes)
// ============================================================================
inline void encodeRGBE(const Vec3& c, uint8_t out[4]) {
    Vec3 v = sanitizeNonNeg(c);
    float m = maxComp(v);
    if (m < 1e-32f) {
        out[0] = out[1] = out[2] = out[3] = 0;
        return;
    }
    int e = 0;
    float mant = std::frexp(m, &e);
    int expByte = e + 128;
    if (expByte <= 0) {
        out[0] = out[1] = out[2] = out[3] = 0;
        return;
    }
    if (expByte > 255) {
        out[0] = out[1] = out[2] = out[3] = 255;
        return;
    }
    float scale = (mant * 256.0f) / m;
    out[0] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.x * scale + 0.5f), 0, 255));
    out[1] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.y * scale + 0.5f), 0, 255));
    out[2] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.z * scale + 0.5f), 0, 255));
    out[3] = static_cast<uint8_t>(expByte);
}

// ============================================================================
// Gzip File Writer (RFC 1952 compatible with browser DecompressionStream)
// ============================================================================
bool writeGzipFile(const fs::path& path, const void* data, size_t size, size_t& outCompressedSize) {
    z_stream zs{};
    if (deflateInit2(&zs, 6, Z_DEFLATED, 15 + 16, 8, Z_DEFAULT_STRATEGY) != Z_OK) {
        return false;
    }
    size_t bound = deflateBound(&zs, static_cast<uLong>(size)) + 64;
    std::vector<uint8_t> out(bound);

    zs.next_in = reinterpret_cast<Bytef*>(const_cast<void*>(data));
    zs.avail_in = static_cast<uInt>(size);
    zs.next_out = out.data();
    zs.avail_out = static_cast<uInt>(out.size());

    int ret = deflate(&zs, Z_FINISH);
    if (ret != Z_STREAM_END) {
        deflateEnd(&zs);
        return false;
    }
    outCompressedSize = zs.total_out;
    deflateEnd(&zs);

    std::ofstream f(path, std::ios::binary);
    if (!f) return false;
    f.write(reinterpret_cast<const char*>(out.data()), static_cast<std::streamsize>(outCompressedSize));
    return static_cast<bool>(f);
}

// ============================================================================
// Split Hot/Cold Triangle Layout & 32-Byte Binned-SAH BVH
// ============================================================================
struct TriAccel {
    Vec3 v0;
    Vec3 e1;
    Vec3 e2;
    uint32_t flags = 0;
};

struct TriShade {
    Vec3 n0, n1, n2;
    Vec3 geomNormal;
    Vec2 uv0, uv1, uv2;
    Vec3 albedo;
    Vec3 emissive;
};

struct AABB {
    Vec3 mn = Vec3(std::numeric_limits<float>::infinity());
    Vec3 mx = Vec3(-std::numeric_limits<float>::infinity());

    void expand(const Vec3& p) {
        mn = minV(mn, p);
        mx = maxV(mx, p);
    }
    void expand(const AABB& b) {
        mn = minV(mn, b.mn);
        mx = maxV(mx, b.mx);
    }
    float surfaceArea() const {
        Vec3 e = mx - mn;
        if (e.x < 0.0f || e.y < 0.0f || e.z < 0.0f) return 0.0f;
        return 2.0f * (e.x * e.y + e.y * e.z + e.z * e.x);
    }
};

struct alignas(32) BVHNode {
    float minX, minY, minZ;
    uint32_t leftFirst;
    float maxX, maxY, maxZ;
    uint32_t count; // 0 => internal (children at leftFirst, leftFirst+1), >0 => leaf
};
static_assert(sizeof(BVHNode) == 32, "BVHNode must be exactly 32 bytes");

struct Ray {
    Vec3 origin;
    Vec3 dir;
    Vec3 invDir;
    float tMin = 0.0f;
    float tMax = 1e30f;

    Ray(const Vec3& o, const Vec3& d, float t0 = 0.0f, float t1 = 1e30f)
        : origin(o), dir(d), tMin(t0), tMax(t1) {
        invDir = {
            1.0f / (std::abs(d.x) > 1e-12f ? d.x : std::copysign(1e-12f, d.x)),
            1.0f / (std::abs(d.y) > 1e-12f ? d.y : std::copysign(1e-12f, d.y)),
            1.0f / (std::abs(d.z) > 1e-12f ? d.z : std::copysign(1e-12f, d.z))
        };
    }
};

struct HitInfo {
    float t = 1e30f;
    float u = 0.0f;
    float v = 0.0f;
    uint32_t triIdx = UINT32_MAX;
};

class BVH {
public:
    std::vector<BVHNode> nodes;
    std::vector<TriAccel> accel;
    std::vector<TriShade> shade;
    AABB sceneBounds;
    float sceneDiag = 10.0f;
    float rayEps = 1e-4f;

    void build(std::vector<TriAccel>&& inAccel, std::vector<TriShade>&& inShade) {
        accel.clear();
        shade.clear();
        nodes.clear();
        if (inAccel.empty()) return;

        const uint32_t n = static_cast<uint32_t>(inAccel.size());
        std::vector<uint32_t> indices(n);
        std::vector<AABB> triBounds(n);
        std::vector<Vec3> triCentroids(n);

        sceneBounds = AABB{};
        for (uint32_t i = 0; i < n; ++i) {
            indices[i] = i;
            const auto& t = inAccel[i];
            Vec3 v1 = t.v0 + t.e1;
            Vec3 v2 = t.v0 + t.e2;
            AABB b;
            b.expand(t.v0);
            b.expand(v1);
            b.expand(v2);
            triBounds[i] = b;
            triCentroids[i] = (t.v0 + v1 + v2) * (1.0f / 3.0f);
            sceneBounds.expand(b);
        }
        sceneDiag = std::max(0.5f, length(sceneBounds.mx - sceneBounds.mn));
        rayEps = std::clamp(sceneDiag * 2e-5f, 1e-4f, 2e-3f);

        nodes.reserve(2 * n);
        nodes.emplace_back();

        struct BuildTask {
            uint32_t nodeIdx;
            uint32_t first;
            uint32_t count;
        };
        std::vector<BuildTask> stack;
        stack.reserve(128);
        stack.push_back({0, 0, n});

        static constexpr int kBins = 12;

        while (!stack.empty()) {
            BuildTask task = stack.back();
            stack.pop_back();

            AABB nodeBox;
            AABB centroidBox;
            for (uint32_t i = task.first; i < task.first + task.count; ++i) {
                uint32_t ti = indices[i];
                nodeBox.expand(triBounds[ti]);
                centroidBox.expand(triCentroids[ti]);
            }

            BVHNode& node = nodes[task.nodeIdx];
            node.minX = nodeBox.mn.x; node.minY = nodeBox.mn.y; node.minZ = nodeBox.mn.z;
            node.maxX = nodeBox.mx.x; node.maxY = nodeBox.mx.y; node.maxZ = nodeBox.mx.z;

            if (task.count <= 4) {
                node.leftFirst = task.first;
                node.count = task.count;
                continue;
            }

            float parentArea = std::max(nodeBox.surfaceArea(), 1e-12f);
            float bestCost = static_cast<float>(task.count);
            int bestAxis = -1;
            float bestSplitPos = 0.0f;

            Vec3 cExtent = centroidBox.mx - centroidBox.mn;
            for (int axis = 0; axis < 3; ++axis) {
                if (cExtent[axis] < 1e-6f) continue;

                struct Bin {
                    AABB box;
                    uint32_t count = 0;
                };
                Bin bins[kBins];
                float scale = static_cast<float>(kBins) / cExtent[axis];
                float cMin = centroidBox.mn[axis];

                for (uint32_t i = task.first; i < task.first + task.count; ++i) {
                    uint32_t ti = indices[i];
                    int bIdx = std::min(kBins - 1, std::max(0, static_cast<int>((triCentroids[ti][axis] - cMin) * scale)));
                    bins[bIdx].count++;
                    bins[bIdx].box.expand(triBounds[ti]);
                }

                float leftArea[kBins - 1];
                uint32_t leftCount[kBins - 1];
                AABB lBox;
                uint32_t lSum = 0;
                for (int i = 0; i < kBins - 1; ++i) {
                    lSum += bins[i].count;
                    lBox.expand(bins[i].box);
                    leftCount[i] = lSum;
                    leftArea[i] = lBox.surfaceArea();
                }

                AABB rBox;
                uint32_t rSum = 0;
                for (int i = kBins - 1; i >= 1; --i) {
                    rSum += bins[i].count;
                    rBox.expand(bins[i].box);
                    uint32_t lc = leftCount[i - 1];
                    if (lc == 0 || rSum == 0) continue;
                    float cost = 0.5f + (leftArea[i - 1] * lc + rBox.surfaceArea() * rSum) / parentArea;
                    if (cost < bestCost) {
                        bestCost = cost;
                        bestAxis = axis;
                        bestSplitPos = cMin + (static_cast<float>(i) / static_cast<float>(kBins)) * cExtent[axis];
                    }
                }
            }

            uint32_t mid = task.first;
            if (bestAxis != -1) {
                auto it = std::partition(indices.begin() + task.first, indices.begin() + task.first + task.count,
                    [&](uint32_t ti) { return triCentroids[ti][bestAxis] < bestSplitPos; });
                mid = static_cast<uint32_t>(it - indices.begin());
            }

            if (mid == task.first || mid == task.first + task.count) {
                if (task.count <= 8) {
                    node.leftFirst = task.first;
                    node.count = task.count;
                    continue;
                }
                int axis = 0;
                if (cExtent.y > cExtent.x && cExtent.y >= cExtent.z) axis = 1;
                else if (cExtent.z > cExtent.x && cExtent.z > cExtent.y) axis = 2;
                mid = task.first + task.count / 2;
                std::nth_element(indices.begin() + task.first, indices.begin() + mid,
                                 indices.begin() + task.first + task.count,
                                 [&](uint32_t a, uint32_t b) { return triCentroids[a][axis] < triCentroids[b][axis]; });
            }

            uint32_t leftIdx = static_cast<uint32_t>(nodes.size());
            nodes.emplace_back();
            nodes.emplace_back();
            nodes[task.nodeIdx].leftFirst = leftIdx;
            nodes[task.nodeIdx].count = 0;

            uint32_t leftCnt = mid - task.first;
            uint32_t rightCnt = task.count - leftCnt;
            stack.push_back({leftIdx + 1, mid, rightCnt});
            stack.push_back({leftIdx, task.first, leftCnt});
        }

        accel.resize(n);
        shade.resize(n);
        for (uint32_t i = 0; i < n; ++i) {
            accel[i] = inAccel[indices[i]];
            shade[i] = inShade[indices[i]];
        }
    }

    static inline bool intersectAABB(const BVHNode& node, const Ray& ray, float bestT, float& tHit) {
        float tx1 = (node.minX - ray.origin.x) * ray.invDir.x;
        float tx2 = (node.maxX - ray.origin.x) * ray.invDir.x;
        float tmin = std::min(tx1, tx2);
        float tmax = std::max(tx1, tx2);

        float ty1 = (node.minY - ray.origin.y) * ray.invDir.y;
        float ty2 = (node.maxY - ray.origin.y) * ray.invDir.y;
        tmin = std::max(tmin, std::min(ty1, ty2));
        tmax = std::min(tmax, std::max(ty1, ty2));

        float tz1 = (node.minZ - ray.origin.z) * ray.invDir.z;
        float tz2 = (node.maxZ - ray.origin.z) * ray.invDir.z;
        tmin = std::max(tmin, std::min(tz1, tz2));
        tmax = std::min(tmax, std::max(tz1, tz2));

        if (tmax >= std::max(tmin, ray.tMin) && tmin < bestT) {
            tHit = tmin;
            return true;
        }
        return false;
    }

    static inline bool intersectTri(const TriAccel& tri, const Ray& ray, float maxT, float& tOut, float& uOut, float& vOut) {
        Vec3 pvec = cross(ray.dir, tri.e2);
        float det = dot(tri.e1, pvec);
        if (std::abs(det) < 1e-10f) return false;
        float invDet = 1.0f / det;
        Vec3 tvec = ray.origin - tri.v0;
        float u = dot(tvec, pvec) * invDet;
        if (u < 0.0f || u > 1.0f) return false;
        Vec3 qvec = cross(tvec, tri.e1);
        float v = dot(ray.dir, qvec) * invDet;
        if (v < 0.0f || u + v > 1.0f) return false;
        float t = dot(tri.e2, qvec) * invDet;
        if (t <= ray.tMin || t >= maxT) return false;
        tOut = t;
        uOut = u;
        vOut = v;
        return true;
    }

    bool traceClosest(const Ray& ray, HitInfo& hit, uint32_t ignoreTri = UINT32_MAX) const {
        if (nodes.empty()) return false;
        hit.t = ray.tMax;
        hit.triIdx = UINT32_MAX;

        float rootT = 0.0f;
        if (!intersectAABB(nodes[0], ray, hit.t, rootT)) return false;

        uint32_t stack[64];
        int sp = 0;
        uint32_t cur = 0;

        while (true) {
            const BVHNode& node = nodes[cur];
            if (node.count > 0) {
                uint32_t end = node.leftFirst + node.count;
                for (uint32_t i = node.leftFirst; i < end; ++i) {
                    if (i == ignoreTri) continue;
                    float t, u, v;
                    if (intersectTri(accel[i], ray, hit.t, t, u, v)) {
                        hit.t = t;
                        hit.u = u;
                        hit.v = v;
                        hit.triIdx = i;
                    }
                }
                if (sp == 0) break;
                cur = stack[--sp];
            } else {
                uint32_t c0 = node.leftFirst;
                uint32_t c1 = c0 + 1;
                float t0 = 0.0f, t1 = 0.0f;
                bool h0 = intersectAABB(nodes[c0], ray, hit.t, t0);
                bool h1 = intersectAABB(nodes[c1], ray, hit.t, t1);
                if (h0 && h1) {
                    if (t0 <= t1) {
                        stack[sp++] = c1;
                        cur = c0;
                    } else {
                        stack[sp++] = c0;
                        cur = c1;
                    }
                } else if (h0) {
                    cur = c0;
                } else if (h1) {
                    cur = c1;
                } else {
                    if (sp == 0) break;
                    cur = stack[--sp];
                }
            }
        }
        return hit.triIdx != UINT32_MAX;
    }

    // Shadow ray transmittance with immediate opaque early-out and colored stained-glass/foliage transmission
    Vec3 traceShadowTransmittance(const Ray& ray, uint32_t ignoreTri = UINT32_MAX) const {
        if (nodes.empty()) return Vec3(1.0f);

        float rootT = 0.0f;
        if (!intersectAABB(nodes[0], ray, ray.tMax, rootT)) return Vec3(1.0f);

        Vec3 transmittance(1.0f);
        int transmissiveHits = 0;

        uint32_t stack[64];
        int sp = 0;
        uint32_t cur = 0;

        while (true) {
            const BVHNode& node = nodes[cur];
            if (node.count > 0) {
                uint32_t end = node.leftFirst + node.count;
                for (uint32_t i = node.leftFirst; i < end; ++i) {
                    if (i == ignoreTri) continue;
                    const TriAccel& ta = accel[i];
                    if ((ta.flags & FLAG_CAST_SHADOW) == 0) continue;
                    float t, u, v;
                    if (intersectTri(ta, ray, ray.tMax, t, u, v)) {
                        if ((ta.flags & FLAG_TRANSMISSIVE) == 0) {
                            return Vec3(0.0f);
                        }
                        transmittance *= clampV(shade[i].albedo * 0.62f, 0.03f, 0.90f);
                        transmissiveHits++;
                        if (transmissiveHits >= 4 || maxComp(transmittance) < 1e-3f) {
                            return Vec3(0.0f);
                        }
                    }
                }
                if (sp == 0) break;
                cur = stack[--sp];
            } else {
                uint32_t c0 = node.leftFirst;
                uint32_t c1 = c0 + 1;
                float t0 = 0.0f, t1 = 0.0f;
                bool h0 = intersectAABB(nodes[c0], ray, ray.tMax, t0);
                bool h1 = intersectAABB(nodes[c1], ray, ray.tMax, t1);
                if (h0 && h1) {
                    stack[sp++] = c1;
                    cur = c0;
                } else if (h0) {
                    cur = c0;
                } else if (h1) {
                    cur = c1;
                } else {
                    if (sp == 0) break;
                    cur = stack[--sp];
                }
            }
        }
        return transmittance;
    }
};

// ============================================================================
// Lighting Environment & Dual-Layer Path Tracer (Sky Bounce-0 vs Multi-Bounce)
// ============================================================================
struct LightingEnv {
    Vec3 sunDir;
    Vec3 sunRadiance;
    Vec3 skyZenith;
    Vec3 skyHorizon;
    Vec3 skyGround;
    float sunAngularRadius = 0.025f;
    float maxClampRadiance = 48.0f;

    Vec3 evalSky(const Vec3& dir) const {
        float y = dir.y;
        Vec3 sky;
        if (y >= 0.0f) {
            float t = std::pow(std::clamp(y, 0.0f, 1.0f), 0.55f);
            sky = mixV(skyHorizon, skyZenith, t);
            float horizonLuma = luma(skyHorizon) + 0.5f * luma(skyZenith);
            if (horizonLuma > 1e-5f) {
                float cosTheta = std::max(0.0f, dot(dir, sunDir));
                float sunMax = std::max(maxComp(sunRadiance), 1e-5f);
                Vec3 sunTint = sunRadiance / sunMax;
                float mie = 0.22f * std::pow(cosTheta, 6.0f) + 0.10f * std::pow(cosTheta, 24.0f);
                sky += sunTint * (mie * horizonLuma);
            }
        } else {
            float t = std::pow(std::clamp(-y, 0.0f, 1.0f), 0.50f);
            sky = mixV(skyHorizon, skyGround, t);
        }
        return sanitizeNonNeg(sky);
    }
};

struct PathSampleResult {
    Vec3 skyRadiance = Vec3(0.0f);    // Direct sky visible at bounce 0 (first ray escapes scene)
    Vec3 bounceRadiance = Vec3(0.0f); // Multi-bounce GI (bounces 1..maxBounces: NEE sun, emissive, transmissive, indirect sky)
    float firstHitDist = 1e30f;
    bool firstHitBackface = false;
};

inline PathSampleResult traceDualPath(
    const BVH& bvh,
    const LightingEnv& env,
    const Vec3& startOrigin,
    const Vec3& dir1,
    uint32_t ignoreTri,
    uint32_t maxBounces,
    RNG& rng
) {
    PathSampleResult res;
    Vec3 throughput(1.0f);
    Vec3 rayOrigin = startOrigin;
    Vec3 rayDir = dir1;
    uint32_t curIgnore = ignoreTri;

    for (uint32_t bounce = 1; bounce <= maxBounces; ++bounce) {
        Ray ray(rayOrigin, rayDir, 0.0f, 1e30f);
        HitInfo hit;
        if (!bvh.traceClosest(ray, hit, curIgnore)) {
            Vec3 skyL = env.evalSky(rayDir);
            if (bounce == 1) {
                res.skyRadiance = skyL;
            } else {
                res.bounceRadiance += throughput * skyL;
            }
            break;
        }

        if (bounce == 1) {
            res.firstHitDist = hit.t;
        }

        const TriAccel& ta = bvh.accel[hit.triIdx];
        const TriShade& ts = bvh.shade[hit.triIdx];
        float w = 1.0f - hit.u - hit.v;
        Vec3 hitPos = ray.origin + ray.dir * hit.t;
        Vec3 shadingN = normalize(ts.n0 * w + ts.n1 * hit.u + ts.n2 * hit.v);
        Vec3 geomN = ts.geomNormal;

        bool isDoubleSided = (ta.flags & FLAG_DOUBLE_SIDED) != 0;
        bool isTransmissive = (ta.flags & FLAG_TRANSMISSIVE) != 0;
        bool hitFront = dot(geomN, ray.dir) < 0.0f;

        if (!hitFront) {
            if (isDoubleSided || isTransmissive) {
                geomN = -geomN;
                shadingN = -shadingN;
            } else {
                if (bounce == 1) res.firstHitBackface = true;
                break;
            }
        }
        if (dot(shadingN, geomN) < 0.0f) {
            shadingN = geomN;
        }

        // Emissive contribution (stained glass glow, torches, sun-lit portals, area lights)
        if (maxComp(ts.emissive) > 0.0f) {
            res.bounceRadiance += throughput * ts.emissive;
        }

        Vec3 albedo = clampV(ts.albedo, 0.0f, 0.96f);
        Vec3 offsetPos = hitPos + geomN * bvh.rayEps;

        // Next-Event Estimation (Direct Sun Bounce) at every bounce 1..maxBounces
        if (maxComp(env.sunRadiance) > 0.0f && maxComp(albedo) > 0.0f) {
            Vec3 sunSampleDir = sampleCone(rng.nextFloat(), rng.nextFloat(), env.sunDir, env.sunAngularRadius);
            float ndl = dot(shadingN, sunSampleDir);
            if (ndl > 0.0f) {
                Ray shadowRay(offsetPos, sunSampleDir, 0.0f, 1e30f);
                Vec3 vis = bvh.traceShadowTransmittance(shadowRay, hit.triIdx);
                if (maxComp(vis) > 0.0f) {
                    Vec3 contrib = throughput * (albedo * kInvPi) * env.sunRadiance * vis * ndl;
                    if (bounce >= 2) {
                        float cl = maxComp(contrib);
                        if (cl > env.maxClampRadiance) contrib *= (env.maxClampRadiance / cl);
                    }
                    res.bounceRadiance += contrib;
                }
            }

            // Back-lit translucent sun transmission (stained glass, canopy leaves, shoji)
            if (isTransmissive) {
                float backNdl = dot(-shadingN, sunSampleDir);
                if (backNdl > 0.0f) {
                    Vec3 backOffsetPos = hitPos - geomN * bvh.rayEps;
                    Ray backShadowRay(backOffsetPos, sunSampleDir, 0.0f, 1e30f);
                    Vec3 vis = bvh.traceShadowTransmittance(backShadowRay, hit.triIdx);
                    if (maxComp(vis) > 0.0f) {
                        Vec3 contrib = throughput * (albedo * (0.55f * kInvPi)) * env.sunRadiance * vis * backNdl;
                        float cl = maxComp(contrib);
                        if (cl > env.maxClampRadiance) contrib *= (env.maxClampRadiance / cl);
                        res.bounceRadiance += contrib;
                    }
                }
            }
        }

        if (bounce == maxBounces) break;

        // Energy-conserving diffuse/transmissive bounce throughput
        Vec3 bounceRho = clampV(albedo, 0.0f, 0.88f);
        throughput *= bounceRho;

        // Unbiased Russian Roulette from bounce 2 onward
        if (bounce >= 2) {
            float pSurvive = std::clamp(maxComp(throughput), 0.08f, 0.95f);
            if (rng.nextFloat() > pSurvive) break;
            throughput *= (1.0f / pSurvive);
        }

        bool transmit = isTransmissive && (rng.nextFloat() < 0.35f);
        Vec3 hemiN = transmit ? -shadingN : shadingN;
        rayDir = sampleCosineHemisphere(rng.nextFloat(), rng.nextFloat(), hemiN);
        rayOrigin = hitPos + (transmit ? -geomN : geomN) * bvh.rayEps;
        curIgnore = hit.triIdx;
    }

    res.skyRadiance = sanitizeNonNeg(res.skyRadiance);
    res.bounceRadiance = sanitizeNonNeg(res.bounceRadiance);
    float m = maxComp(res.bounceRadiance);
    if (m > env.maxClampRadiance * 2.0f) {
        res.bounceRadiance *= (env.maxClampRadiance * 2.0f / m);
    }
    return res;
}

// ============================================================================
// Conservative UV2 Lightmap Rasterizer
// ============================================================================
struct LightmapTexel {
    Vec3 worldPos;
    Vec3 shadingNormal = Vec3(0.0f, 1.0f, 0.0f);
    Vec3 geomNormal = Vec3(0.0f, 1.0f, 0.0f);
    uint32_t triIdx = UINT32_MAX;
    uint8_t priority = 0; // 0 = empty, 1 = conservative edge, 2 = center interior
    float bestMinBary = -1e9f;
};

static inline bool computeBarycentric2D(const Vec2& p, const Vec2& a, const Vec2& b, const Vec2& c,
                                       float& w0, float& w1, float& w2) {
    float det = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    if (std::abs(det) < 1e-10f) return false;
    float invDet = 1.0f / det;
    w0 = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) * invDet;
    w1 = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) * invDet;
    w2 = 1.0f - w0 - w1;
    return true;
}

static inline Vec2 closestPointOnSegment(const Vec2& p, const Vec2& a, const Vec2& b) {
    Vec2 ab = b - a;
    float denom = ab.x * ab.x + ab.y * ab.y;
    if (denom < 1e-12f) return a;
    float t = std::clamp(((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / denom, 0.0f, 1.0f);
    return a + ab * t;
}

static inline Vec2 closestPointOnTriangle2D(const Vec2& p, const Vec2& a, const Vec2& b, const Vec2& c) {
    Vec2 c0 = closestPointOnSegment(p, a, b);
    Vec2 c1 = closestPointOnSegment(p, b, c);
    Vec2 c2 = closestPointOnSegment(p, c, a);
    auto d2 = [&](const Vec2& q) {
        float dx = p.x - q.x, dy = p.y - q.y;
        return dx * dx + dy * dy;
    };
    float l0 = d2(c0), l1 = d2(c1), l2 = d2(c2);
    if (l0 <= l1 && l0 <= l2) return c0;
    if (l1 <= l2) return c1;
    return c2;
}

void rasterizeLightmapTexels(const BVH& bvh, uint32_t W, uint32_t H, std::vector<LightmapTexel>& texels) {
    texels.assign(static_cast<size_t>(W) * H, LightmapTexel{});

    static constexpr float subOffsets[4][2] = {
        {0.25f, 0.25f}, {0.75f, 0.25f}, {0.25f, 0.75f}, {0.75f, 0.75f}
    };

    const float fw = static_cast<float>(W);
    const float fh = static_cast<float>(H);

    for (uint32_t ti = 0; ti < static_cast<uint32_t>(bvh.accel.size()); ++ti) {
        const TriAccel& ta = bvh.accel[ti];
        if ((ta.flags & FLAG_RECEIVE_LIGHTMAP) == 0) continue;
        const TriShade& ts = bvh.shade[ti];

        Vec2 p0(ts.uv0.x * fw, ts.uv0.y * fh);
        Vec2 p1(ts.uv1.x * fw, ts.uv1.y * fh);
        Vec2 p2(ts.uv2.x * fw, ts.uv2.y * fh);

        float area2 = std::abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
        if (area2 < 1e-6f) continue;

        int minX = std::max(0, static_cast<int>(std::floor(std::min({p0.x, p1.x, p2.x}))) - 1);
        int maxX = std::min(static_cast<int>(W) - 1, static_cast<int>(std::ceil(std::max({p0.x, p1.x, p2.x}))));
        int minY = std::max(0, static_cast<int>(std::floor(std::min({p0.y, p1.y, p2.y}))) - 1);
        int maxY = std::min(static_cast<int>(H) - 1, static_cast<int>(std::ceil(std::max({p0.y, p1.y, p2.y}))));

        Vec3 v1 = ta.v0 + ta.e1;
        Vec3 v2 = ta.v0 + ta.e2;

        auto writeTexel = [&](int x, int y, float w0, float w1, float w2, uint8_t prio, float quality) {
            LightmapTexel& dst = texels[static_cast<size_t>(y) * W + x];
            if (prio < dst.priority) return;
            if (prio == dst.priority && quality <= dst.bestMinBary) return;

            w0 = std::max(0.0f, w0);
            w1 = std::max(0.0f, w1);
            w2 = std::max(0.0f, w2);
            float sum = w0 + w1 + w2;
            if (sum <= 1e-8f) { w0 = w1 = w2 = 1.0f / 3.0f; }
            else { float inv = 1.0f / sum; w0 *= inv; w1 *= inv; w2 *= inv; }

            Vec3 wp = ta.v0 * w0 + v1 * w1 + v2 * w2;
            Vec3 sn = normalize(ts.n0 * w0 + ts.n1 * w1 + ts.n2 * w2);
            Vec3 gn = ts.geomNormal;
            if (dot(gn, sn) < 0.0f) gn = -gn;

            dst.worldPos = wp;
            dst.shadingNormal = sn;
            dst.geomNormal = gn;
            dst.triIdx = ti;
            dst.priority = prio;
            dst.bestMinBary = quality;
        };

        for (int y = minY; y <= maxY; ++y) {
            for (int x = minX; x <= maxX; ++x) {
                Vec2 center(static_cast<float>(x) + 0.5f, static_cast<float>(y) + 0.5f);
                float w0, w1, w2;
                if (!computeBarycentric2D(center, p0, p1, p2, w0, w1, w2)) continue;

                float minB = std::min({w0, w1, w2});
                if (minB >= -1e-4f) {
                    writeTexel(x, y, w0, w1, w2, 2, minB);
                    continue;
                }

                int hits = 0;
                float sw0 = 0.0f, sw1 = 0.0f, sw2 = 0.0f;
                for (int s = 0; s < 4; ++s) {
                    Vec2 sp(static_cast<float>(x) + subOffsets[s][0], static_cast<float>(y) + subOffsets[s][1]);
                    float a, b, c;
                    if (computeBarycentric2D(sp, p0, p1, p2, a, b, c) && std::min({a, b, c}) >= -1e-4f) {
                        sw0 += a; sw1 += b; sw2 += c;
                        hits++;
                    }
                }
                if (hits > 0) {
                    float invH = 1.0f / static_cast<float>(hits);
                    writeTexel(x, y, sw0 * invH, sw1 * invH, sw2 * invH, 1, static_cast<float>(hits));
                } else {
                    Vec2 closest = closestPointOnTriangle2D(center, p0, p1, p2);
                    float dx = std::abs(closest.x - center.x);
                    float dy = std::abs(closest.y - center.y);
                    if (dx <= 0.55f && dy <= 0.55f) {
                        float a, b, c;
                        if (computeBarycentric2D(closest, p0, p1, p2, a, b, c)) {
                            float distSq = dx * dx + dy * dy;
                            writeTexel(x, y, a, b, c, 1, -distSq);
                        }
                    }
                }
            }
        }
    }
}

// ============================================================================
// Dual-Layer Texel Buffer, Edge-Preserving 3-Pass A-Trous & 12px Dilation
// ============================================================================
struct BakedTexelV2 {
    Vec3 skyIrradiance = Vec3(0.0f);
    Vec3 bounceIrradiance = Vec3(0.0f);
    Vec3 domDir = Vec3(0.0f, 1.0f, 0.0f);     // 3D irradiance-weighted incoming dir (projected to 2D tangent slope at pack time)
    Vec3 basisNormal = Vec3(0.0f, 1.0f, 0.0f);// Carried through dilation so UV gutters project cleanly
    float contactAO = 1.0f;                   // Short-range 0.02m..1.4m hemisphere contact AO
    uint8_t valid = 0;
};

void denoiseATrousV2(
    std::vector<BakedTexelV2>& buf,
    const std::vector<LightmapTexel>& geom,
    uint32_t W,
    uint32_t H,
    float sceneDiag,
    uint32_t numThreads
) {
    static constexpr float h[5] = {1.0f / 16.0f, 1.0f / 4.0f, 3.0f / 8.0f, 1.0f / 4.0f, 1.0f / 16.0f};
    std::vector<BakedTexelV2> tmp(buf.size());

    float maxWorldDist = std::clamp(sceneDiag * 0.045f, 0.20f, 2.2f);
    float maxWorldDistSq = maxWorldDist * maxWorldDist;
    float sigmaPlane = std::clamp(sceneDiag * 0.007f, 0.025f, 0.22f);
    float invTwoSigmaPlaneSq = 1.0f / (2.0f * sigmaPlane * sigmaPlane);

    const int steps[3] = {1, 2, 4};
    const float sigmaBounce[3] = {1.15f, 0.80f, 0.55f};
    const float sigmaSky[3]    = {0.95f, 0.65f, 0.45f};
    const float sigmaAO[3]     = {0.26f, 0.20f, 0.14f};

    for (int pass = 0; pass < 3; ++pass) {
        int step = steps[pass];
        float sB = sigmaBounce[pass];
        float sS = sigmaSky[pass];
        float invSigAO = 1.0f / sigmaAO[pass];
        std::atomic<uint32_t> nextRow{0};

        auto worker = [&]() {
            while (true) {
                uint32_t y0 = nextRow.fetch_add(16, std::memory_order_relaxed);
                if (y0 >= H) break;
                uint32_t y1 = std::min(H, y0 + 16);

                for (uint32_t y = y0; y < y1; ++y) {
                    for (uint32_t x = 0; x < W; ++x) {
                        size_t idx = static_cast<size_t>(y) * W + x;
                        const BakedTexelV2& center = buf[idx];
                        if (!center.valid) {
                            tmp[idx] = center;
                            continue;
                        }
                        const LightmapTexel& gCenter = geom[idx];
                        float cBounceLuma = luma(center.bounceIrradiance);
                        float cSkyLuma    = luma(center.skyIrradiance);
                        float invBounceScale = 1.0f / (sB * (cBounceLuma + 0.22f));
                        float invSkyScale    = 1.0f / (sS * (cSkyLuma + 0.20f));

                        Vec3 sumSky(0.0f);
                        Vec3 sumBounce(0.0f);
                        Vec3 sumDir(0.0f);
                        float sumAO = 0.0f;
                        float sumWSky = 0.0f;
                        float sumWBounce = 0.0f;
                        float sumWAO = 0.0f;

                        for (int dy = -2; dy <= 2; ++dy) {
                            int ny = static_cast<int>(y) + dy * step;
                            if (ny < 0 || ny >= static_cast<int>(H)) continue;
                            float ky = h[dy + 2];

                            for (int dx = -2; dx <= 2; ++dx) {
                                int nx = static_cast<int>(x) + dx * step;
                                if (nx < 0 || nx >= static_cast<int>(W)) continue;

                                size_t nIdx = static_cast<size_t>(ny) * W + nx;
                                const BakedTexelV2& nb = buf[nIdx];
                                if (!nb.valid) continue;

                                float wGeom = ky * h[dx + 2];
                                float wSky = wGeom;
                                float wBnc = wGeom;
                                float wAO  = wGeom;

                                if (dx != 0 || dy != 0) {
                                    const LightmapTexel& gNb = geom[nIdx];
                                    float ndot = dot(gCenter.shadingNormal, gNb.shadingNormal);
                                    if (ndot < 0.78f) continue;

                                    Vec3 dp = gNb.worldPos - gCenter.worldPos;
                                    float d2 = lengthSq(dp);
                                    if (d2 > maxWorldDistSq) continue;

                                    float planeDist = std::abs(dot(dp, gCenter.shadingNormal));
                                    float wN = std::pow(ndot, 16.0f);
                                    float wP = std::exp(-(planeDist * planeDist) * invTwoSigmaPlaneSq);
                                    float geomFactor = wN * wP;

                                    float dB = std::abs(luma(nb.bounceIrradiance) - cBounceLuma);
                                    float dS = std::abs(luma(nb.skyIrradiance) - cSkyLuma);
                                    float dA = std::abs(nb.contactAO - center.contactAO);

                                    wBnc *= geomFactor * std::exp(-dB * invBounceScale);
                                    wSky *= geomFactor * std::exp(-dS * invSkyScale);
                                    // Keep short-range contact AO razor-sharp at plinths/corners
                                    wAO  *= geomFactor * std::exp(-dA * invSigAO);
                                }

                                sumBounce += nb.bounceIrradiance * wBnc;
                                sumDir    += nb.domDir * wBnc;
                                sumWBounce += wBnc;

                                sumSky  += nb.skyIrradiance * wSky;
                                sumWSky += wSky;

                                sumAO  += nb.contactAO * wAO;
                                sumWAO += wAO;
                            }
                        }

                        BakedTexelV2 out = center;
                        if (sumWSky > 1e-8f) {
                            out.skyIrradiance = sanitizeNonNeg(sumSky / sumWSky);
                        }
                        if (sumWBounce > 1e-8f) {
                            out.bounceIrradiance = sanitizeNonNeg(sumBounce / sumWBounce);
                            float dLen = length(sumDir);
                            out.domDir = (dLen > 1e-6f) ? (sumDir / dLen) : gCenter.shadingNormal;
                        }
                        if (sumWAO > 1e-8f) {
                            out.contactAO = std::clamp(sumAO / sumWAO, 0.0f, 1.0f);
                        }
                        tmp[idx] = out;
                    }
                }
            }
        };

        std::vector<std::thread> threads;
        threads.reserve(numThreads);
        for (uint32_t t = 0; t < numThreads; ++t) threads.emplace_back(worker);
        for (auto& th : threads) th.join();
        buf.swap(tmp);
    }
}

void dilateGuttersV2(std::vector<BakedTexelV2>& buf, uint32_t W, uint32_t H, int passes, uint32_t numThreads) {
    static constexpr int ox[8] = {-1, 0, 1, -1, 1, -1, 0, 1};
    static constexpr int oy[8] = {-1, -1, -1, 0, 0, 1, 1, 1};
    static constexpr float ow[8] = {0.7071f, 1.0f, 0.7071f, 1.0f, 1.0f, 0.7071f, 1.0f, 0.7071f};

    std::vector<BakedTexelV2> next(buf.size());
    for (int p = 0; p < passes; ++p) {
        std::atomic<uint32_t> nextRow{0};
        std::atomic<bool> anyFilled{false};

        auto worker = [&]() {
            bool localFilled = false;
            while (true) {
                uint32_t y0 = nextRow.fetch_add(32, std::memory_order_relaxed);
                if (y0 >= H) break;
                uint32_t y1 = std::min(H, y0 + 32);

                for (uint32_t y = y0; y < y1; ++y) {
                    for (uint32_t x = 0; x < W; ++x) {
                        size_t idx = static_cast<size_t>(y) * W + x;
                        if (buf[idx].valid) {
                            next[idx] = buf[idx];
                            continue;
                        }

                        Vec3 sumSky(0.0f), sumBnc(0.0f), sumDir(0.0f), sumN(0.0f);
                        float sumAO = 0.0f;
                        float sumW = 0.0f;

                        for (int k = 0; k < 8; ++k) {
                            int nx = static_cast<int>(x) + ox[k];
                            int ny = static_cast<int>(y) + oy[k];
                            if (nx < 0 || nx >= static_cast<int>(W) || ny < 0 || ny >= static_cast<int>(H)) continue;
                            const BakedTexelV2& nb = buf[static_cast<size_t>(ny) * W + nx];
                            if (!nb.valid) continue;
                            float w = ow[k];
                            sumSky += nb.skyIrradiance * w;
                            sumBnc += nb.bounceIrradiance * w;
                            sumDir += nb.domDir * w;
                            sumN   += nb.basisNormal * w;
                            sumAO  += nb.contactAO * w;
                            sumW   += w;
                        }

                        if (sumW > 0.0f) {
                            float invW = 1.0f / sumW;
                            BakedTexelV2 filled;
                            filled.skyIrradiance = sumSky * invW;
                            filled.bounceIrradiance = sumBnc * invW;
                            float dl = length(sumDir);
                            float nl = length(sumN);
                            filled.basisNormal = (nl > 1e-6f) ? (sumN / nl) : Vec3(0.0f, 1.0f, 0.0f);
                            filled.domDir = (dl > 1e-6f) ? (sumDir / dl) : filled.basisNormal;
                            filled.contactAO = std::clamp(sumAO * invW, 0.0f, 1.0f);
                            filled.valid = 1;
                            next[idx] = filled;
                            localFilled = true;
                        } else {
                            next[idx] = buf[idx];
                        }
                    }
                }
            }
            if (localFilled) anyFilled.store(true, std::memory_order_relaxed);
        };

        std::vector<std::thread> threads;
        threads.reserve(numThreads);
        for (uint32_t t = 0; t < numThreads; ++t) threads.emplace_back(worker);
        for (auto& th : threads) th.join();

        buf.swap(next);
        if (!anyFilled.load(std::memory_order_relaxed)) break;
    }
}

// ============================================================================
// 6-Face 3D Ambient-Cube Voxel (+X, -X, +Y, -Y, +Z, -Z)
// ============================================================================
struct AmbientCubeVoxel {
    std::array<Vec3, 6> faces{}; // 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z, 5:-Z
    uint8_t valid = 0;
};

// ============================================================================
// Per-Vertex Contact GI/AO Baker (GIV2)
// ============================================================================
struct ContactVertResult {
    uint8_t contactAO = 255;
    uint8_t skyVis = 255;
    uint8_t warmBounce = 0;
    uint8_t alpha = 255;
};

void bakeContactVertices(
    const BVH& bvh,
    const LightingEnv& env,
    const std::vector<ContactVertInput>& verts,
    uint32_t contactSpp,
    uint32_t numThreads,
    std::vector<ContactVertResult>& outResults,
    uint32_t& outNanCount
) {
    const uint32_t n = static_cast<uint32_t>(verts.size());
    outResults.resize(n);
    if (n == 0) {
        outNanCount = 0;
        return;
    }

    static constexpr float kR2A1 = 0.75487766624669276f;
    static constexpr float kR2A2 = 0.56984029099805327f;
    const float invSpp = 1.0f / static_cast<float>(contactSpp);
    const float rayOffset = std::max(bvh.rayEps, 0.005f);
    const float invRange = 1.0f / (kVertAoMaxDist - kVertAoMinDist);

    std::atomic<uint32_t> nextIdx{0};
    std::atomic<uint32_t> nanCnt{0};

    auto worker = [&]() {
        uint32_t localNans = 0;
        while (true) {
            uint32_t i0 = nextIdx.fetch_add(64, std::memory_order_relaxed);
            if (i0 >= n) break;
            uint32_t i1 = std::min(n, i0 + 64);

            for (uint32_t i = i0; i < i1; ++i) {
                const auto& v = verts[i];
                Vec3 pos(v.px, v.py, v.pz);
                Vec3 nrm(v.nx, v.ny, v.nz);
                if (!isFiniteV(pos) || !isFiniteV(nrm)) {
                    localNans++;
                    outResults[i] = {255, 255, 0, 255};
                    continue;
                }
                nrm = (lengthSq(nrm) > 1e-10f) ? normalize(nrm) : Vec3(0.0f, 1.0f, 0.0f);
                Vec3 origin = pos + nrm * rayOffset;

                RNG rng(static_cast<uint64_t>(i) * 0x9e3779b97f4a7c15ULL ^ 0xbf58476d1ce4e5b9ULL, i + 31ULL);
                float rx0 = rng.nextFloat();
                float ry0 = rng.nextFloat();

                float aoSum = 0.0f;
                float skySum = 0.0f;
                float bounceSum = 0.0f;

                for (uint32_t s = 0; s < contactSpp; ++s) {
                    float u1 = frac(rx0 + static_cast<float>(s + 1) * kR2A1);
                    float u2 = frac(ry0 + static_cast<float>(s + 1) * kR2A2);
                    Vec3 dir = sampleCosineHemisphere(u1, u2, nrm);

                    Ray ray(origin, dir, 0.0f, 1e30f);
                    HitInfo hit;
                    if (!bvh.traceClosest(ray, hit)) {
                        aoSum += 1.0f;
                        skySum += 1.0f;
                        continue;
                    }

                    // Crisp short-range contact AO in [0.015m .. 1.50m]
                    float tNorm = (hit.t - kVertAoMinDist) * invRange;
                    aoSum += smoothstep01(tNorm);

                    const TriAccel& ta = bvh.accel[hit.triIdx];
                    const TriShade& ts = bvh.shade[hit.triIdx];
                    bool isDbl = (ta.flags & FLAG_DOUBLE_SIDED) != 0;
                    bool isTrans = (ta.flags & FLAG_TRANSMISSIVE) != 0;
                    Vec3 hitGeomN = ts.geomNormal;
                    bool hitFront = dot(hitGeomN, dir) < 0.0f;

                    if (isTrans) {
                        skySum += std::clamp(luma(ts.albedo) * 0.35f, 0.0f, 0.5f);
                    }

                    if (!hitFront) {
                        if (isDbl || isTrans) {
                            hitGeomN = -hitGeomN;
                        } else {
                            continue;
                        }
                    }

                    // Local 1-bounce warm bounce intensity (emissive + direct sunlit surface bounce)
                    Vec3 hitL = ts.emissive;
                    if (maxComp(env.sunRadiance) > 0.0f && maxComp(ts.albedo) > 0.0f) {
                        float ndl = dot(hitGeomN, env.sunDir);
                        if (ndl > 0.0f) {
                            Vec3 hitPos = origin + dir * hit.t + hitGeomN * bvh.rayEps;
                            Ray sRay(hitPos, env.sunDir, 0.0f, 1e30f);
                            Vec3 vis = bvh.traceShadowTransmittance(sRay, hit.triIdx);
                            hitL += (ts.albedo * kInvPi) * env.sunRadiance * vis * ndl;
                        }
                    }
                    // Warm-weighted luminance for bounce channel
                    float bEnergy = 0.45f * hitL.x + 0.40f * hitL.y + 0.15f * hitL.z;
                    bounceSum += std::min(bEnergy, 6.0f);
                }

                float ao = std::clamp(aoSum * invSpp, 0.0f, 1.0f);
                float skyV = std::clamp(skySum * invSpp, 0.0f, 1.0f);
                float rawBounce = std::max(0.0f, bounceSum * invSpp * kPi);
                float warmB = std::clamp(rawBounce / (1.0f + rawBounce), 0.0f, 1.0f);

                if (!std::isfinite(ao) || !std::isfinite(skyV) || !std::isfinite(warmB)) {
                    localNans++;
                    ao = 1.0f; skyV = 1.0f; warmB = 0.0f;
                }

                outResults[i] = {
                    static_cast<uint8_t>(std::clamp(static_cast<int>(ao * 255.0f + 0.5f), 0, 255)),
                    static_cast<uint8_t>(std::clamp(static_cast<int>(skyV * 255.0f + 0.5f), 0, 255)),
                    static_cast<uint8_t>(std::clamp(static_cast<int>(warmB * 255.0f + 0.5f), 0, 255)),
                    255u
                };
            }
        }
        nanCnt.fetch_add(localNans, std::memory_order_relaxed);
    };

    std::vector<std::thread> threads;
    threads.reserve(numThreads);
    for (uint32_t t = 0; t < numThreads; ++t) threads.emplace_back(worker);
    for (auto& th : threads) th.join();
    outNanCount = nanCnt.load();
}

// ============================================================================
// Bake Stats & Main Pipeline
// ============================================================================
struct BakeStatsV2 {
    uint32_t triCount = 0;
    uint32_t validTexels = 0;
    uint32_t totalTexels = 0;
    uint32_t nudgedProbes = 0;
    uint32_t filledProbes = 0;
    uint32_t contactVertCount = 0;
    uint32_t nanCount = 0;
    uint32_t threads = 1;
    double bvhSeconds = 0.0;
    double lightmapSeconds = 0.0;
    double denoiseSeconds = 0.0;
    double cubeSeconds = 0.0;
    double contactSeconds = 0.0;
    double totalSeconds = 0.0;
    Vec3 avgSky = Vec3(0.0f);
    Vec3 avgBounce = Vec3(0.0f);
    Vec3 maxBounce = Vec3(0.0f);
    float avgContactAO = 1.0f;
    size_t sizeSkyGz = 0;
    size_t sizeBounceGz = 0;
    size_t sizeDirV2Gz = 0;
    size_t sizeCubeGz = 0;
    size_t sizeContactGz = 0;
};

struct BakeOptionsV2 {
    uint32_t numThreads = 10;
    uint32_t contactSpp = 80;
    int dilationPasses = 12;
    bool doDenoise = true;
    bool writePreviewPPM = false;
};

static void writePPM(const fs::path& path, uint32_t W, uint32_t H,
                     const std::vector<BakedTexelV2>& baked, int mode) {
    // mode: 0 = sky, 1 = bounce, 2 = combined
    std::ofstream ppm(path, std::ios::binary);
    if (!ppm) return;
    ppm << "P6\n" << W << " " << H << "\n255\n";
    auto tm = [](float v) -> uint8_t {
        float mapped = v / (1.0f + v);
        float g = std::pow(std::clamp(mapped, 0.0f, 1.0f), 1.0f / 2.2f);
        return static_cast<uint8_t>(std::clamp(static_cast<int>(g * 255.0f + 0.5f), 0, 255));
    };
    for (int y = static_cast<int>(H) - 1; y >= 0; --y) {
        for (uint32_t x = 0; x < W; ++x) {
            const auto& bt = baked[static_cast<size_t>(y) * W + x];
            Vec3 irr = (mode == 0) ? bt.skyIrradiance
                     : (mode == 1) ? bt.bounceIrradiance
                                   : (bt.skyIrradiance + bt.bounceIrradiance);
            Vec3 c = irr * kInvPi;
            uint8_t rgb[3] = {tm(c.x), tm(c.y), tm(c.z)};
            ppm.write(reinterpret_cast<const char*>(rgb), 3);
        }
    }
}

bool runBakeV2(
    const SceneHeader& hdr,
    const std::vector<TriRecord>& rawTris,
    const std::vector<ContactVertInput>& contactVerts,
    const fs::path& outDir,
    const BakeOptionsV2& opts,
    BakeStatsV2& stats,
    std::vector<BakedTexelV2>* outLightmap = nullptr,
    std::vector<AmbientCubeVoxel>* outCube = nullptr,
    std::vector<ContactVertResult>* outContact = nullptr
) {
    auto tTotalStart = std::chrono::steady_clock::now();
    stats = BakeStatsV2{};
    stats.triCount = static_cast<uint32_t>(rawTris.size());
    stats.threads = std::max(1u, opts.numThreads);

    // 1. Convert triangles & build SAH BVH
    auto tBvhStart = std::chrono::steady_clock::now();
    std::vector<TriAccel> buildAccel;
    std::vector<TriShade> buildShade;
    buildAccel.reserve(rawTris.size());
    buildShade.reserve(rawTris.size());

    for (const auto& r : rawTris) {
        Vec3 v0(r.v0), v1(r.v1), v2(r.v2);
        Vec3 e1 = v1 - v0;
        Vec3 e2 = v2 - v0;
        Vec3 gnRaw = cross(e1, e2);
        if (lengthSq(gnRaw) < 1e-16f) continue;
        Vec3 gn = normalize(gnRaw);

        TriAccel ta;
        ta.v0 = v0;
        ta.e1 = e1;
        ta.e2 = e2;
        ta.flags = r.flags;

        TriShade ts;
        ts.geomNormal = gn;
        Vec3 n0(r.n0), n1(r.n1), n2(r.n2);
        ts.n0 = (lengthSq(n0) > 1e-10f) ? normalize(n0) : gn;
        ts.n1 = (lengthSq(n1) > 1e-10f) ? normalize(n1) : gn;
        ts.n2 = (lengthSq(n2) > 1e-10f) ? normalize(n2) : gn;
        ts.uv0 = {r.uv0[0], r.uv0[1]};
        ts.uv1 = {r.uv1[0], r.uv1[1]};
        ts.uv2 = {r.uv2[0], r.uv2[1]};
        ts.albedo = sanitizeNonNeg(Vec3(r.albedo));
        ts.emissive = sanitizeNonNeg(Vec3(r.emissive));

        buildAccel.push_back(ta);
        buildShade.push_back(ts);
    }

    BVH bvh;
    bvh.build(std::move(buildAccel), std::move(buildShade));
    auto tBvhEnd = std::chrono::steady_clock::now();
    stats.bvhSeconds = std::chrono::duration<double>(tBvhEnd - tBvhStart).count();

    LightingEnv env;
    env.sunDir = normalize(Vec3(hdr.sunDir));
    env.sunRadiance = sanitizeNonNeg(Vec3(hdr.sunRadiance));
    env.skyZenith = sanitizeNonNeg(Vec3(hdr.skyZenith));
    env.skyHorizon = sanitizeNonNeg(Vec3(hdr.skyHorizon));
    env.skyGround = sanitizeNonNeg(Vec3(hdr.skyGround));
    env.sunAngularRadius = std::clamp(hdr.sunAngularRadius, 0.0f, 0.25f);
    float envScale = std::max({1.0f, maxComp(env.sunRadiance), maxComp(env.skyZenith), maxComp(env.skyHorizon)});
    env.maxClampRadiance = std::max(32.0f, envScale * 8.0f);

    // 2. Rasterize UV2 lightmap texels (up to 2048x2048+)
    const uint32_t W = std::max(1u, hdr.lmWidth);
    const uint32_t H = std::max(1u, hdr.lmHeight);
    const uint32_t spp = (hdr.lmSamples > 0) ? hdr.lmSamples : 256u;
    const uint32_t maxBounces = std::clamp((hdr.maxBounces > 0) ? hdr.maxBounces : 5u, 1u, 10u);
    stats.totalTexels = W * H;

    auto tLmStart = std::chrono::steady_clock::now();
    std::vector<LightmapTexel> geomTexels;
    rasterizeLightmapTexels(bvh, W, H, geomTexels);

    std::vector<BakedTexelV2> baked(static_cast<size_t>(W) * H);
    uint32_t validCount = 0;
    for (const auto& gt : geomTexels) {
        if (gt.priority > 0) validCount++;
    }
    stats.validTexels = validCount;

    // 3. Multi-threaded tile-based dual-layer lightmap path tracing
    static constexpr uint32_t kTile = 16;
    const uint32_t tilesX = (W + kTile - 1) / kTile;
    const uint32_t tilesY = (H + kTile - 1) / kTile;
    const uint32_t totalTiles = tilesX * tilesY;
    std::atomic<uint32_t> nextTile{0};

    static constexpr float kR2A1 = 0.75487766624669276f;
    static constexpr float kR2A2 = 0.56984029099805327f;
    const float invContactRange = 1.0f / (kContactAoMaxDist - kContactAoMinDist);

    auto lmWorker = [&]() {
        while (true) {
            uint32_t tileIdx = nextTile.fetch_add(1, std::memory_order_relaxed);
            if (tileIdx >= totalTiles) break;

            uint32_t tx = tileIdx % tilesX;
            uint32_t ty = tileIdx / tilesX;
            uint32_t x0 = tx * kTile;
            uint32_t y0 = ty * kTile;
            uint32_t x1 = std::min(W, x0 + kTile);
            uint32_t y1 = std::min(H, y0 + kTile);

            for (uint32_t y = y0; y < y1; ++y) {
                for (uint32_t x = x0; x < x1; ++x) {
                    size_t idx = static_cast<size_t>(y) * W + x;
                    const LightmapTexel& gt = geomTexels[idx];
                    if (gt.priority == 0) continue;

                    uint64_t seed = (static_cast<uint64_t>(y) * 1315423911ULL) ^
                                    (static_cast<uint64_t>(x) * 2654435761ULL) ^
                                    0x9e3779b97f4a7c15ULL;
                    RNG rng(seed, idx + 1ULL);
                    float rx0 = rng.nextFloat();
                    float ry0 = rng.nextFloat();

                    Vec3 startOrigin = gt.worldPos + gt.geomNormal * bvh.rayEps;
                    Vec3 skySum(0.0f);
                    Vec3 bounceSum(0.0f);
                    Vec3 domDirSum(0.0f);
                    float aoSum = 0.0f;

                    for (uint32_t s = 0; s < spp; ++s) {
                        float u1 = frac(rx0 + static_cast<float>(s + 1) * kR2A1);
                        float u2 = frac(ry0 + static_cast<float>(s + 1) * kR2A2);
                        Vec3 dir1 = sampleCosineHemisphere(u1, u2, gt.shadingNormal);

                        if (dot(dir1, gt.geomNormal) <= 0.002f) {
                            dir1 = normalize(dir1 + gt.geomNormal * 0.05f);
                        }

                        PathSampleResult pr = traceDualPath(bvh, env, startOrigin, dir1, gt.triIdx, maxBounces, rng);
                        skySum += pr.skyRadiance;
                        bounceSum += pr.bounceRadiance;

                        // Weight dominant direction primarily by multi-bounce + sky opening
                        float wDir = luma(pr.bounceRadiance) + 0.45f * luma(pr.skyRadiance) + 1e-4f;
                        domDirSum += dir1 * wDir;

                        // Short-range hemisphere contact AO (0.02m .. 1.40m)
                        float tNorm = (pr.firstHitDist - kContactAoMinDist) * invContactRange;
                        aoSum += smoothstep01(tNorm);
                    }

                    float invSpp = 1.0f / static_cast<float>(spp);
                    BakedTexelV2 bt;
                    bt.skyIrradiance = sanitizeNonNeg(skySum * (kPi * invSpp));
                    bt.bounceIrradiance = sanitizeNonNeg(bounceSum * (kPi * invSpp));
                    bt.contactAO = std::clamp(aoSum * invSpp, 0.0f, 1.0f);
                    bt.basisNormal = gt.shadingNormal;

                    float dLen = length(domDirSum);
                    Vec3 dDir = (dLen > 1e-6f) ? (domDirSum / dLen) : gt.shadingNormal;
                    if (dot(dDir, gt.shadingNormal) < 0.05f) {
                        dDir = normalize(dDir + gt.shadingNormal * 0.25f);
                    }
                    bt.domDir = dDir;
                    bt.valid = 1;
                    baked[idx] = bt;
                }
            }
        }
    };

    {
        std::vector<std::thread> workers;
        workers.reserve(stats.threads);
        for (uint32_t t = 0; t < stats.threads; ++t) workers.emplace_back(lmWorker);
        for (auto& th : workers) th.join();
    }
    auto tLmEnd = std::chrono::steady_clock::now();
    stats.lightmapSeconds = std::chrono::duration<double>(tLmEnd - tLmStart).count();

    // 4. Edge-preserving 3-pass A-Trous denoiser + 12px UV seam dilation
    auto tDenStart = std::chrono::steady_clock::now();
    if (opts.doDenoise && validCount > 0) {
        denoiseATrousV2(baked, geomTexels, W, H, bvh.sceneDiag, stats.threads);
    }
    if (validCount > 0 && opts.dilationPasses > 0) {
        dilateGuttersV2(baked, W, H, opts.dilationPasses, stats.threads);
    }
    auto tDenEnd = std::chrono::steady_clock::now();
    stats.denoiseSeconds = std::chrono::duration<double>(tDenEnd - tDenStart).count();

    // Verify zero NaNs/Infs across entire lightmap and gather stats
    Vec3 sumSky(0.0f), sumBounce(0.0f), maxBounce(0.0f);
    double sumAO = 0.0;
    uint32_t nanCnt = 0;
    for (size_t i = 0; i < baked.size(); ++i) {
        auto& bt = baked[i];
        if (!isFiniteV(bt.skyIrradiance) || !isFiniteV(bt.bounceIrradiance) ||
            !isFiniteV(bt.domDir) || !isFiniteV(bt.basisNormal) || !std::isfinite(bt.contactAO)) {
            nanCnt++;
            bt.skyIrradiance = Vec3(0.0f);
            bt.bounceIrradiance = Vec3(0.0f);
            bt.domDir = Vec3(0.0f, 1.0f, 0.0f);
            bt.basisNormal = Vec3(0.0f, 1.0f, 0.0f);
            bt.contactAO = 1.0f;
        }
        if (geomTexels[i].priority > 0) {
            sumSky += bt.skyIrradiance;
            sumBounce += bt.bounceIrradiance;
            maxBounce = maxV(maxBounce, bt.bounceIrradiance);
            sumAO += bt.contactAO;
        }
    }
    if (validCount > 0) {
        float invV = 1.0f / static_cast<float>(validCount);
        stats.avgSky = sumSky * invV;
        stats.avgBounce = sumBounce * invV;
        stats.maxBounce = maxBounce;
        stats.avgContactAO = static_cast<float>(sumAO * invV);
    }

    // 5. 6-Face 3D Ambient-Cube Volume (volume_cube.bin.gz, magic GIC2)
    auto tCubeStart = std::chrono::steady_clock::now();
    const uint32_t pdX = std::max(1u, hdr.probeDims[0]);
    const uint32_t pdY = std::max(1u, hdr.probeDims[1]);
    const uint32_t pdZ = std::max(1u, hdr.probeDims[2]);
    const uint32_t totalProbes = pdX * pdY * pdZ;
    const uint32_t pSpp = std::max(24u, (hdr.probeSamples > 0) ? hdr.probeSamples : 128u);

    Vec3 pMin(hdr.probeMin);
    Vec3 pMax(hdr.probeMax);
    Vec3 pSpan = maxV(pMax - pMin, Vec3(1e-3f));
    Vec3 pStep(pSpan.x / pdX, pSpan.y / pdY, pSpan.z / pdZ);
    float nudgeMargin = std::clamp(std::min({pStep.x, pStep.y, pStep.z}) * 0.14f, 0.04f, 0.25f);

    std::vector<AmbientCubeVoxel> cubeVol(totalProbes);
    std::atomic<uint32_t> nextProbe{0};
    std::atomic<uint32_t> nudgedCount{0};

    auto checkInsideSolid = [&](const Vec3& pos, Vec3& outNudgePos) -> int {
        static constexpr uint32_t kCheckRays = 26;
        uint32_t backfaceHits = 0;
        float nearestBackT = 1e30f;
        Vec3 nearestBackPos(0.0f);
        Vec3 nearestBackN(0.0f, 1.0f, 0.0f);

        for (uint32_t i = 0; i < kCheckRays; ++i) {
            Vec3 d = fibonacciSphere(i, kCheckRays, 0.37f, 0.5f);
            Ray r(pos, d, 0.0f, 1e30f);
            HitInfo h;
            if (bvh.traceClosest(r, h)) {
                const TriAccel& ta = bvh.accel[h.triIdx];
                const TriShade& ts = bvh.shade[h.triIdx];
                bool dbl = (ta.flags & (FLAG_DOUBLE_SIDED | FLAG_TRANSMISSIVE)) != 0;
                if (!dbl && dot(ts.geomNormal, d) > 0.0f) {
                    backfaceHits++;
                    if (h.t < nearestBackT) {
                        nearestBackT = h.t;
                        nearestBackPos = pos + d * h.t;
                        nearestBackN = ts.geomNormal;
                    }
                }
            }
        }
        if (backfaceHits * 100 < kCheckRays * 40) {
            outNudgePos = pos;
            return 0;
        }
        if (nearestBackT < std::max({pStep.x, pStep.y, pStep.z}) * 1.5f) {
            Vec3 cand = nearestBackPos + nearestBackN * nudgeMargin;
            uint32_t candBack = 0;
            for (uint32_t i = 0; i < 14; ++i) {
                Vec3 d = fibonacciSphere(i, 14, 1.13f, 0.5f);
                Ray r(cand, d, 0.0f, 1e30f);
                HitInfo h;
                if (bvh.traceClosest(r, h)) {
                    const TriAccel& ta = bvh.accel[h.triIdx];
                    const TriShade& ts = bvh.shade[h.triIdx];
                    bool dbl = (ta.flags & (FLAG_DOUBLE_SIDED | FLAG_TRANSMISSIVE)) != 0;
                    if (!dbl && dot(ts.geomNormal, d) > 0.0f) candBack++;
                }
            }
            if (candBack * 100 < 14 * 35) {
                outNudgePos = cand;
                return 1;
            }
        }
        return 2;
    };

    auto cubeWorker = [&]() {
        while (true) {
            uint32_t pIdx = nextProbe.fetch_add(1, std::memory_order_relaxed);
            if (pIdx >= totalProbes) break;

            uint32_t ix = pIdx % pdX;
            uint32_t iy = (pIdx / pdX) % pdY;
            uint32_t iz = pIdx / (pdX * pdY);

            Vec3 pos(
                pMin.x + ((static_cast<float>(ix) + 0.5f) / static_cast<float>(pdX)) * pSpan.x,
                pMin.y + ((static_cast<float>(iy) + 0.5f) / static_cast<float>(pdY)) * pSpan.y,
                pMin.z + ((static_cast<float>(iz) + 0.5f) / static_cast<float>(pdZ)) * pSpan.z
            );

            Vec3 tracePos = pos;
            int status = checkInsideSolid(pos, tracePos);
            if (status == 2) {
                cubeVol[pIdx].valid = 0;
                continue;
            }
            if (status == 1) {
                nudgedCount.fetch_add(1, std::memory_order_relaxed);
            }

            RNG rng(static_cast<uint64_t>(pIdx) * 0x9e3779b97f4a7c15ULL ^ 0x517cc1b727220a95ULL, pIdx + 17ULL);
            float rotPhi = rng.nextFloat() * kTwoPi;

            std::array<Vec3, 6> faceSum{};
            std::array<float, 6> faceW{};
            Vec3 isoSum(0.0f);
            uint32_t validRays = 0;

            for (uint32_t s = 0; s < pSpp; ++s) {
                Vec3 dir = fibonacciSphere(s, pSpp, rotPhi, rng.nextFloat());
                PathSampleResult pr = traceDualPath(bvh, env, tracePos, dir, UINT32_MAX, maxBounces, rng);
                if (pr.firstHitBackface) continue;

                Vec3 L = pr.skyRadiance + pr.bounceRadiance;
                validRays++;
                isoSum += L;

                // Cosine-weighted projection onto all 6 cardinal ambient cube faces (+X,-X,+Y,-Y,+Z,-Z)
                if (dir.x > 0.0f) { faceSum[0] += L * dir.x;  faceW[0] += dir.x; }
                else              { faceSum[1] += L * (-dir.x); faceW[1] += (-dir.x); }

                if (dir.y > 0.0f) { faceSum[2] += L * dir.y;  faceW[2] += dir.y; }
                else              { faceSum[3] += L * (-dir.y); faceW[3] += (-dir.y); }

                if (dir.z > 0.0f) { faceSum[4] += L * dir.z;  faceW[4] += dir.z; }
                else              { faceSum[5] += L * (-dir.z); faceW[5] += (-dir.z); }
            }

            if (validRays == 0) {
                cubeVol[pIdx].valid = 0;
                continue;
            }

            Vec3 isoIrr = sanitizeNonNeg(isoSum * (kPi / static_cast<float>(validRays)));
            AmbientCubeVoxel vox;
            for (int f = 0; f < 6; ++f) {
                if (faceW[f] > 1e-4f) {
                    vox.faces[f] = sanitizeNonNeg(faceSum[f] * (kPi / faceW[f]));
                } else {
                    vox.faces[f] = isoIrr;
                }
            }
            vox.valid = 1;
            cubeVol[pIdx] = vox;
        }
    };

    {
        std::vector<std::thread> workers;
        workers.reserve(stats.threads);
        for (uint32_t t = 0; t < stats.threads; ++t) workers.emplace_back(cubeWorker);
        for (auto& th : workers) th.join();
    }
    stats.nudgedProbes = nudgedCount.load();

    // 3D 6-neighbor dilation for any voxels trapped inside thick solids
    uint32_t filledCnt = 0;
    {
        static constexpr int d3[6][3] = {{-1,0,0},{1,0,0},{0,-1,0},{0,1,0},{0,0,-1},{0,0,1}};
        std::vector<AmbientCubeVoxel> nextC = cubeVol;
        for (int pass = 0; pass < 6; ++pass) {
            bool any = false;
            for (uint32_t z = 0; z < pdZ; ++z) {
                for (uint32_t y = 0; y < pdY; ++y) {
                    for (uint32_t x = 0; x < pdX; ++x) {
                        size_t idx = (static_cast<size_t>(z) * pdY + y) * pdX + x;
                        if (cubeVol[idx].valid) { nextC[idx] = cubeVol[idx]; continue; }
                        std::array<Vec3, 6> acc{};
                        int cnt = 0;
                        for (int k = 0; k < 6; ++k) {
                            int nx = static_cast<int>(x) + d3[k][0];
                            int ny = static_cast<int>(y) + d3[k][1];
                            int nz = static_cast<int>(z) + d3[k][2];
                            if (nx < 0 || nx >= static_cast<int>(pdX) ||
                                ny < 0 || ny >= static_cast<int>(pdY) ||
                                nz < 0 || nz >= static_cast<int>(pdZ)) continue;
                            const auto& nb = cubeVol[(static_cast<size_t>(nz) * pdY + ny) * pdX + nx];
                            if (!nb.valid) continue;
                            for (int f = 0; f < 6; ++f) acc[f] += nb.faces[f];
                            cnt++;
                        }
                        if (cnt > 0) {
                            float inv = 1.0f / static_cast<float>(cnt);
                            for (int f = 0; f < 6; ++f) nextC[idx].faces[f] = acc[f] * inv;
                            nextC[idx].valid = 1;
                            filledCnt++;
                            any = true;
                        } else {
                            nextC[idx] = cubeVol[idx];
                        }
                    }
                }
            }
            cubeVol.swap(nextC);
            if (!any) break;
        }
    }
    stats.filledProbes = filledCnt;

    // Sanitize cube volume against NaNs/Infs
    for (auto& vox : cubeVol) {
        for (int f = 0; f < 6; ++f) {
            if (!isFiniteV(vox.faces[f])) {
                nanCnt++;
                vox.faces[f] = Vec3(0.0f);
            }
        }
    }
    auto tCubeEnd = std::chrono::steady_clock::now();
    stats.cubeSeconds = std::chrono::duration<double>(tCubeEnd - tCubeStart).count();

    // 6. Optional Per-Vertex Contact GI/AO (contact_ao.bin.gz, magic GIV2)
    std::vector<ContactVertResult> contactRes;
    if (!contactVerts.empty()) {
        auto tConStart = std::chrono::steady_clock::now();
        uint32_t contactNans = 0;
        bakeContactVertices(bvh, env, contactVerts, opts.contactSpp, stats.threads, contactRes, contactNans);
        nanCnt += contactNans;
        stats.contactVertCount = static_cast<uint32_t>(contactRes.size());
        auto tConEnd = std::chrono::steady_clock::now();
        stats.contactSeconds = std::chrono::duration<double>(tConEnd - tConStart).count();
    }
    stats.nanCount = nanCnt;

    // 7. Pack & write gzipped v2 outputs
    fs::create_directories(outDir);

    const size_t numPixels = static_cast<size_t>(W) * H;
    std::vector<uint8_t> skyBytes(numPixels * 4);
    std::vector<uint8_t> bounceBytes(numPixels * 4);
    std::vector<uint8_t> dirV2Bytes(numPixels * 4);

    for (size_t i = 0; i < numPixels; ++i) {
        const auto& bt = baked[i];
        encodeRGBE(bt.skyIrradiance, &skyBytes[i * 4]);
        encodeRGBE(bt.bounceIrradiance, &bounceBytes[i * 4]);

        Vec3 nBasis = normalize(bt.basisNormal);
        Vec3 T, B;
        buildWorldTangentBasis(nBasis, T, B);

        Vec3 dDir = normalize(bt.domDir);
        float sx = std::clamp(dot(dDir, T), -1.0f, 1.0f);
        float sy = std::clamp(dot(dDir, B), -1.0f, 1.0f);
        float horizMag = std::sqrt(std::min(1.0f, sx * sx + sy * sy));
        float bLuma = luma(bt.bounceIrradiance);
        float sLuma = luma(bt.skyIrradiance);
        float bounceFrac = bLuma / std::max(bLuma + sLuma, 1e-4f);
        float dirConf = std::clamp(horizMag * 1.15f + 0.30f * bounceFrac, 0.0f, 1.0f);

        dirV2Bytes[i * 4 + 0] = static_cast<uint8_t>(std::clamp(static_cast<int>((sx * 0.5f + 0.5f) * 255.0f + 0.5f), 0, 255));
        dirV2Bytes[i * 4 + 1] = static_cast<uint8_t>(std::clamp(static_cast<int>((sy * 0.5f + 0.5f) * 255.0f + 0.5f), 0, 255));
        dirV2Bytes[i * 4 + 2] = static_cast<uint8_t>(std::clamp(static_cast<int>(dirConf * 255.0f + 0.5f), 0, 255));
        dirV2Bytes[i * 4 + 3] = static_cast<uint8_t>(std::clamp(static_cast<int>(bt.contactAO * 255.0f + 0.5f), 0, 255));
    }

    if (!writeGzipFile(outDir / "lightmap_sky.rgbe.gz", skyBytes.data(), skyBytes.size(), stats.sizeSkyGz)) {
        std::cerr << "Error writing lightmap_sky.rgbe.gz\n";
        return false;
    }
    if (!writeGzipFile(outDir / "lightmap_bounce.rgbe.gz", bounceBytes.data(), bounceBytes.size(), stats.sizeBounceGz)) {
        std::cerr << "Error writing lightmap_bounce.rgbe.gz\n";
        return false;
    }
    if (!writeGzipFile(outDir / "lightmap_dir_v2.rgba.gz", dirV2Bytes.data(), dirV2Bytes.size(), stats.sizeDirV2Gz)) {
        std::cerr << "Error writing lightmap_dir_v2.rgba.gz\n";
        return false;
    }

    // Pack 6-face Ambient-Cube Volume (48-byte GIC2 header + 6 consecutive Dx*Dy*Dz*4 RGBE slabs)
    const size_t slabBytes = static_cast<size_t>(totalProbes) * 4;
    std::vector<uint8_t> cubeBytes(sizeof(CubeVolumeHeader) + slabBytes * 6);
    CubeVolumeHeader ch{};
    std::memcpy(ch.magic, "GIC2", 4);
    ch.version = 2;
    ch.dimX = pdX; ch.dimY = pdY; ch.dimZ = pdZ;
    ch.probeMin[0] = pMin.x; ch.probeMin[1] = pMin.y; ch.probeMin[2] = pMin.z;
    ch.probeMax[0] = pMax.x; ch.probeMax[1] = pMax.y; ch.probeMax[2] = pMax.z;
    ch.encoding = 2;
    std::memcpy(cubeBytes.data(), &ch, sizeof(CubeVolumeHeader));

    uint8_t* slabBase = cubeBytes.data() + sizeof(CubeVolumeHeader);
    for (int f = 0; f < 6; ++f) {
        uint8_t* dst = slabBase + static_cast<size_t>(f) * slabBytes;
        for (uint32_t i = 0; i < totalProbes; ++i) {
            encodeRGBE(cubeVol[i].faces[f], &dst[static_cast<size_t>(i) * 4]);
        }
    }

    if (!writeGzipFile(outDir / "volume_cube.bin.gz", cubeBytes.data(), cubeBytes.size(), stats.sizeCubeGz)) {
        std::cerr << "Error writing volume_cube.bin.gz\n";
        return false;
    }

    // Pack Per-Vertex Contact AO (16-byte GIV2 header + count * 4 uint8)
    if (!contactRes.empty()) {
        std::vector<uint8_t> conBytes(sizeof(ContactAOHeader) + contactRes.size() * 4);
        ContactAOHeader cah{};
        std::memcpy(cah.magic, "GIV2", 4);
        cah.version = 2;
        cah.count = static_cast<uint32_t>(contactRes.size());
        cah.reserved = 0;
        std::memcpy(conBytes.data(), &cah, sizeof(ContactAOHeader));
        uint8_t* pOut = conBytes.data() + sizeof(ContactAOHeader);
        for (size_t i = 0; i < contactRes.size(); ++i) {
            pOut[i * 4 + 0] = contactRes[i].contactAO;
            pOut[i * 4 + 1] = contactRes[i].skyVis;
            pOut[i * 4 + 2] = contactRes[i].warmBounce;
            pOut[i * 4 + 3] = contactRes[i].alpha;
        }
        if (!writeGzipFile(outDir / "contact_ao.bin.gz", conBytes.data(), conBytes.size(), stats.sizeContactGz)) {
            std::cerr << "Error writing contact_ao.bin.gz\n";
            return false;
        }
    }

    if (opts.writePreviewPPM) {
        writePPM(outDir / "lightmap_sky_preview.ppm", W, H, baked, 0);
        writePPM(outDir / "lightmap_bounce_preview.ppm", W, H, baked, 1);
        writePPM(outDir / "lightmap_combined_preview.ppm", W, H, baked, 2);
    }

    auto tTotalEnd = std::chrono::steady_clock::now();
    stats.totalSeconds = std::chrono::duration<double>(tTotalEnd - tTotalStart).count();

    // Write gi_meta.json (v2 schema)
    {
        std::ofstream mf(outDir / "gi_meta.json");
        if (!mf) {
            std::cerr << "Error writing gi_meta.json\n";
            return false;
        }
        double covPct = (stats.totalTexels > 0)
            ? (100.0 * static_cast<double>(stats.validTexels) / static_cast<double>(stats.totalTexels))
            : 0.0;
        mf << "{\n"
           << "  \"version\": 2,\n"
           << "  \"lmWidth\": " << W << ",\n"
           << "  \"lmHeight\": " << H << ",\n"
           << "  \"lmSamples\": " << spp << ",\n"
           << "  \"maxBounces\": " << maxBounces << ",\n"
           << "  \"probeDims\": [" << pdX << ", " << pdY << ", " << pdZ << "],\n"
           << "  \"probeSamples\": " << pSpp << ",\n"
           << "  \"probeMin\": [" << pMin.x << ", " << pMin.y << ", " << pMin.z << "],\n"
           << "  \"probeMax\": [" << pMax.x << ", " << pMax.y << ", " << pMax.z << "],\n"
           << "  \"sunDir\": [" << env.sunDir.x << ", " << env.sunDir.y << ", " << env.sunDir.z << "],\n"
           << "  \"sunRadiance\": [" << env.sunRadiance.x << ", " << env.sunRadiance.y << ", " << env.sunRadiance.z << "],\n"
           << "  \"skyZenith\": [" << env.skyZenith.x << ", " << env.skyZenith.y << ", " << env.skyZenith.z << "],\n"
           << "  \"skyHorizon\": [" << env.skyHorizon.x << ", " << env.skyHorizon.y << ", " << env.skyHorizon.z << "],\n"
           << "  \"skyGround\": [" << env.skyGround.x << ", " << env.skyGround.y << ", " << env.skyGround.z << "],\n"
           << "  \"sunAngularRadius\": " << env.sunAngularRadius << ",\n"
           << "  \"contactAoRangeMeters\": [" << kContactAoMinDist << ", " << kContactAoMaxDist << "],\n"
           << "  \"dilationPx\": " << opts.dilationPasses << ",\n"
           << "  \"volumeEncoding\": \"ambient_cube_6face_rgbe_GIC2\",\n"
           << "  \"irradianceUnits\": \"linear_hdr_irradiance_divide_by_pi_for_lambertian\",\n"
           << "  \"files\": {\n"
           << "    \"sky\": \"lightmap_sky.rgbe.gz\",\n"
           << "    \"bounce\": \"lightmap_bounce.rgbe.gz\",\n"
           << "    \"dirV2\": \"lightmap_dir_v2.rgba.gz\",\n"
           << "    \"volumeCube\": \"volume_cube.bin.gz\"";
        if (!contactRes.empty()) {
            mf << ",\n    \"contactAO\": \"contact_ao.bin.gz\"";
        }
        mf << "\n  },\n"
           << "  \"stats\": {\n"
           << "    \"triCount\": " << stats.triCount << ",\n"
           << "    \"validTexels\": " << stats.validTexels << ",\n"
           << "    \"coveragePct\": " << covPct << ",\n"
           << "    \"nudgedProbes\": " << stats.nudgedProbes << ",\n"
           << "    \"filledProbes\": " << stats.filledProbes << ",\n"
           << "    \"contactVertCount\": " << stats.contactVertCount << ",\n"
           << "    \"nanCount\": " << stats.nanCount << ",\n"
           << "    \"threads\": " << stats.threads << ",\n"
           << "    \"bakeSeconds\": " << stats.totalSeconds << ",\n"
           << "    \"avgSky\": [" << stats.avgSky.x << ", " << stats.avgSky.y << ", " << stats.avgSky.z << "],\n"
           << "    \"avgBounce\": [" << stats.avgBounce.x << ", " << stats.avgBounce.y << ", " << stats.avgBounce.z << "],\n"
           << "    \"maxBounce\": [" << stats.maxBounce.x << ", " << stats.maxBounce.y << ", " << stats.maxBounce.z << "],\n"
           << "    \"avgContactAO\": " << stats.avgContactAO << ",\n"
           << "    \"sizesBytes\": {\n"
           << "      \"skyGz\": " << stats.sizeSkyGz << ",\n"
           << "      \"bounceGz\": " << stats.sizeBounceGz << ",\n"
           << "      \"dirV2Gz\": " << stats.sizeDirV2Gz << ",\n"
           << "      \"volumeCubeGz\": " << stats.sizeCubeGz << ",\n"
           << "      \"contactAoGz\": " << stats.sizeContactGz << "\n"
           << "    }\n"
           << "  }\n"
           << "}\n";
    }

    if (outLightmap) *outLightmap = std::move(baked);
    if (outCube) *outCube = std::move(cubeVol);
    if (outContact) *outContact = std::move(contactRes);
    return true;
}

// ============================================================================
// Built-In GI v2 Self-Test (Dual-Layer + 5 Bounces + 6-Face Cube + Contact AO)
// ============================================================================
static void addQuad(
    std::vector<TriRecord>& tris,
    const Vec3& p0, const Vec3& p1, const Vec3& p2, const Vec3& p3,
    const Vec3& normal,
    const Vec2& uvMin, const Vec2& uvMax,
    const Vec3& albedo,
    const Vec3& emissive,
    uint32_t flags
) {
    auto makeTri = [&](const Vec3& a, const Vec3& b, const Vec3& c,
                       const Vec2& ua, const Vec2& ub, const Vec2& uc) {
        TriRecord r{};
        r.v0[0] = a.x; r.v0[1] = a.y; r.v0[2] = a.z;
        r.v1[0] = b.x; r.v1[1] = b.y; r.v1[2] = b.z;
        r.v2[0] = c.x; r.v2[1] = c.y; r.v2[2] = c.z;
        r.n0[0] = normal.x; r.n0[1] = normal.y; r.n0[2] = normal.z;
        r.n1[0] = normal.x; r.n1[1] = normal.y; r.n1[2] = normal.z;
        r.n2[0] = normal.x; r.n2[1] = normal.y; r.n2[2] = normal.z;
        r.uv0[0] = ua.x; r.uv0[1] = ua.y;
        r.uv1[0] = ub.x; r.uv1[1] = ub.y;
        r.uv2[0] = uc.x; r.uv2[1] = uc.y;
        r.albedo[0] = albedo.x; r.albedo[1] = albedo.y; r.albedo[2] = albedo.z;
        r.emissive[0] = emissive.x; r.emissive[1] = emissive.y; r.emissive[2] = emissive.z;
        r.flags = flags;
        tris.push_back(r);
    };
    Vec2 u0(uvMin.x, uvMin.y);
    Vec2 u1(uvMax.x, uvMin.y);
    Vec2 u2(uvMax.x, uvMax.y);
    Vec2 u3(uvMin.x, uvMax.y);
    makeTri(p0, p1, p2, u0, u1, u2);
    makeTri(p0, p2, p3, u0, u2, u3);
}

int runSelfTest(const fs::path& outDir, uint32_t numThreads) {
    std::printf("[gi_baker_v2] Running GI v2 self-test (256x256 dual-layer, 128 spp, 5 bounces, 8x8x8 6-face cube, contact AO, %u threads)...\n", numThreads);

    SceneHeader hdr{};
    std::memcpy(hdr.magic, "GIB1", 4);
    hdr.version = 1;
    hdr.lmWidth = 256;
    hdr.lmHeight = 256;
    hdr.lmSamples = 128;
    hdr.maxBounces = 5;
    hdr.probeDims[0] = 8; hdr.probeDims[1] = 8; hdr.probeDims[2] = 8;
    hdr.probeSamples = 96;
    hdr.probeMin[0] = -0.95f; hdr.probeMin[1] = 0.05f; hdr.probeMin[2] = -0.95f;
    hdr.probeMax[0] =  0.95f; hdr.probeMax[1] = 1.95f; hdr.probeMax[2] =  0.95f;

    Vec3 sDir = normalize(Vec3(0.0f, 0.42f, 0.91f));
    hdr.sunDir[0] = sDir.x; hdr.sunDir[1] = sDir.y; hdr.sunDir[2] = sDir.z;
    hdr.sunRadiance[0] = 6.0f; hdr.sunRadiance[1] = 5.6f; hdr.sunRadiance[2] = 4.8f;
    hdr.skyZenith[0] = 0.16f; hdr.skyZenith[1] = 0.28f; hdr.skyZenith[2] = 0.56f;
    hdr.skyHorizon[0] = 0.35f; hdr.skyHorizon[1] = 0.40f; hdr.skyHorizon[2] = 0.48f;
    hdr.skyGround[0] = 0.08f; hdr.skyGround[1] = 0.07f; hdr.skyGround[2] = 0.06f;
    hdr.sunAngularRadius = 0.025f;

    std::vector<TriRecord> tris;
    const uint32_t kWallFlags = FLAG_CAST_SHADOW | FLAG_RECEIVE_LIGHTMAP;

    auto tileUV = [](int col, int row, Vec2& mn, Vec2& mx) {
        const float cw = 1.0f / 3.0f;
        const float ch = 1.0f / 2.0f;
        const float pad = 0.03f;
        mn = {col * cw + pad, row * ch + pad};
        mx = {(col + 1) * cw - pad, (row + 1) * ch - pad};
    };

    const Vec3 white(0.78f, 0.78f, 0.78f);
    const Vec3 redWall(0.84f, 0.06f, 0.05f);
    const Vec3 greenWall(0.05f, 0.84f, 0.07f);
    const Vec3 zero(0.0f);
    Vec2 uMin, uMax;

    // Floor
    tileUV(0, 0, uMin, uMax);
    addQuad(tris, {-1,0,1}, {1,0,1}, {1,0,-1}, {-1,0,-1}, {0,1,0}, uMin, uMax, white, zero, kWallFlags);
    // Ceiling
    tileUV(1, 0, uMin, uMax);
    addQuad(tris, {-1,2,-1}, {1,2,-1}, {1,2,1}, {-1,2,1}, {0,-1,0}, uMin, uMax, white, zero, kWallFlags);
    // Back wall
    tileUV(2, 0, uMin, uMax);
    addQuad(tris, {-1,0,-1}, {1,0,-1}, {1,2,-1}, {-1,2,-1}, {0,0,1}, uMin, uMax, white, zero, kWallFlags);
    // Left Red wall
    tileUV(0, 1, uMin, uMax);
    addQuad(tris, {-1,0,1}, {-1,0,-1}, {-1,2,-1}, {-1,2,1}, {1,0,0}, uMin, uMax, redWall, zero, kWallFlags);
    // Right Green wall
    tileUV(1, 1, uMin, uMax);
    addQuad(tris, {1,0,-1}, {1,0,1}, {1,2,1}, {1,2,-1}, {-1,0,0}, uMin, uMax, greenWall, zero, kWallFlags);
    // Ceiling emissive lamp
    addQuad(tris, {-0.40f, 1.985f, -0.40f}, {0.40f, 1.985f, -0.40f}, {0.40f, 1.985f, 0.40f}, {-0.40f, 1.985f, 0.40f},
            {0,-1,0}, {0,0}, {0,0}, Vec3(0.0f), Vec3(7.0f, 7.0f, 7.0f), FLAG_CAST_SHADOW);
    // Pedestal box
    tileUV(2, 1, uMin, uMax);
    addQuad(tris, {-0.30f, 0.55f, 0.30f}, {0.30f, 0.55f, 0.30f}, {0.30f, 0.55f, -0.30f}, {-0.30f, 0.55f, -0.30f},
            {0,1,0}, uMin, uMax, white, zero, kWallFlags);
    addQuad(tris, {0.30f,0,-0.30f}, {-0.30f,0,-0.30f}, {-0.30f,0.55f,-0.30f}, {0.30f,0.55f,-0.30f}, {0,0,-1}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {-0.30f,0,0.30f}, {0.30f,0,0.30f}, {0.30f,0.55f,0.30f}, {-0.30f,0.55f,0.30f}, {0,0,1}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {-0.30f,0,-0.30f}, {-0.30f,0,0.30f}, {-0.30f,0.55f,0.30f}, {-0.30f,0.55f,-0.30f}, {-1,0,0}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {0.30f,0,0.30f}, {0.30f,0,-0.30f}, {0.30f,0.55f,-0.30f}, {0.30f,0.55f,0.30f}, {1,0,0}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);

    hdr.triCount = static_cast<uint32_t>(tris.size());

    // Synthetic contact-AO probe vertices:
    //   [0] tight corner against floor & back wall (must have dark contactAO)
    //   [1] pedestal base seam (must have tight contactAO)
    //   [2] high open front air facing +Z (must have bright contactAO & high skyVis)
    std::vector<ContactVertInput> testVerts = {
        {-0.96f, 0.03f, -0.96f,  0.577f, 0.577f, 0.577f},
        { 0.31f, 0.02f,  0.00f,  1.000f, 0.000f, 0.000f},
        { 0.00f, 1.00f,  1.20f,  0.000f, 0.000f, 1.000f},
    };

    BakeOptionsV2 opts;
    opts.numThreads = numThreads;
    opts.contactSpp = 80;
    opts.dilationPasses = 12;
    opts.doDenoise = true;
    opts.writePreviewPPM = true;

    BakeStatsV2 stats;
    std::vector<BakedTexelV2> lm;
    std::vector<AmbientCubeVoxel> cube;
    std::vector<ContactVertResult> conRes;

    if (!runBakeV2(hdr, tris, testVerts, outDir, opts, stats, &lm, &cube, &conRes)) {
        std::cerr << "[FAIL] gi_baker_v2 self-test execution failed!\n";
        return 1;
    }

    auto sampleRegion = [&](int col, int row, float rx0, float rx1, float ry0, float ry1, int field) -> Vec3 {
        Vec2 u0, u1;
        tileUV(col, row, u0, u1);
        int px0 = static_cast<int>((u0.x + (u1.x - u0.x) * rx0) * hdr.lmWidth);
        int px1 = static_cast<int>((u0.x + (u1.x - u0.x) * rx1) * hdr.lmWidth);
        int py0 = static_cast<int>((u0.y + (u1.y - u0.y) * ry0) * hdr.lmHeight);
        int py1 = static_cast<int>((u0.y + (u1.y - u0.y) * ry1) * hdr.lmHeight);
        Vec3 sum(0.0f);
        int cnt = 0;
        for (int y = py0; y < py1; ++y) {
            for (int x = px0; x < px1; ++x) {
                const auto& t = lm[static_cast<size_t>(y) * hdr.lmWidth + x];
                if (field == 0) sum += t.skyIrradiance;
                else if (field == 1) sum += t.bounceIrradiance;
                else sum += Vec3(t.contactAO);
                cnt++;
            }
        }
        return cnt > 0 ? (sum / static_cast<float>(cnt)) : Vec3(0.0f);
    };

    Vec3 floorSkyFront = sampleRegion(0, 0, 0.35f, 0.65f, 0.05f, 0.25f, 0);
    Vec3 ceilNearRed   = sampleRegion(1, 0, 0.05f, 0.25f, 0.25f, 0.75f, 1);
    Vec3 ceilNearGreen = sampleRegion(1, 0, 0.75f, 0.95f, 0.25f, 0.75f, 1);
    float floorCornerAO = sampleRegion(0, 0, 0.02f, 0.12f, 0.88f, 0.98f, 2).x;
    float floorFrontAO  = sampleRegion(0, 0, 0.40f, 0.60f, 0.05f, 0.20f, 2).x;

    // Center 6-face ambient cube voxel (4, 4, 4)
    const auto& midVox = cube[(4 * 8 + 4) * 8 + 4];
    Vec3 cubeFaceNX = midVox.faces[1]; // -X looks toward left RED wall
    Vec3 cubeFacePX = midVox.faces[0]; // +X looks toward right GREEN wall

    float cornerVertAO = conRes[0].contactAO / 255.0f;
    float openVertAO   = conRes[2].contactAO / 255.0f;
    float openVertSky  = conRes[2].skyVis / 255.0f;

    std::printf("\n=== GI Baker v2 Self-Test Results ===\n");
    std::printf("  Threads / Time    : %u threads | %.3fs total (BVH %.3fs, LM %.3fs, Denoise+12px %.3fs, Cube %.3fs, Contact %.3fs)\n",
                stats.threads, stats.totalSeconds, stats.bvhSeconds, stats.lightmapSeconds,
                stats.denoiseSeconds, stats.cubeSeconds, stats.contactSeconds);
    std::printf("  Valid Texels      : %u / %u (%.1f%%) | NaNs: %u\n",
                stats.validTexels, stats.totalTexels,
                100.0 * stats.validTexels / std::max(1u, stats.totalTexels), stats.nanCount);
    std::printf("  Output Gzip Sizes : sky=%zu B, bounce=%zu B, dir_v2=%zu B, cube=%zu B, contact=%zu B\n",
                stats.sizeSkyGz, stats.sizeBounceGz, stats.sizeDirV2Gz, stats.sizeCubeGz, stats.sizeContactGz);
    std::printf("  Floor Front Sky   : R=%.3f G=%.3f B=%.3f\n", floorSkyFront.x, floorSkyFront.y, floorSkyFront.z);
    std::printf("  Ceil Bounce (Red) : R=%.3f G=%.3f B=%.3f (R/G=%.2fx)\n",
                ceilNearRed.x, ceilNearRed.y, ceilNearRed.z, ceilNearRed.x / std::max(ceilNearRed.y, 1e-4f));
    std::printf("  Ceil Bounce (Grn) : R=%.3f G=%.3f B=%.3f (G/R=%.2fx)\n",
                ceilNearGreen.x, ceilNearGreen.y, ceilNearGreen.z, ceilNearGreen.y / std::max(ceilNearGreen.x, 1e-4f));
    std::printf("  LM Contact AO     : corner=%.3f vs front=%.3f\n", floorCornerAO, floorFrontAO);
    std::printf("  6-Face Cube (-X)  : R=%.3f G=%.3f B=%.3f (Red wall)\n", cubeFaceNX.x, cubeFaceNX.y, cubeFaceNX.z);
    std::printf("  6-Face Cube (+X)  : R=%.3f G=%.3f B=%.3f (Green wall)\n", cubeFacePX.x, cubeFacePX.y, cubeFacePX.z);
    std::printf("  Vertex Contact AO : corner=%.3f vs open=%.3f (openSky=%.3f)\n", cornerVertAO, openVertAO, openVertSky);

    bool ok = true;
    if (stats.nanCount != 0) { std::cerr << "[FAIL] NaNs detected!\n"; ok = false; }
    if (!stats.sizeSkyGz || !stats.sizeBounceGz || !stats.sizeDirV2Gz || !stats.sizeCubeGz || !stats.sizeContactGz) {
        std::cerr << "[FAIL] Missing/empty gzip output!\n"; ok = false;
    }
    if (luma(floorSkyFront) < 0.08f) { std::cerr << "[FAIL] Sky layer too dark at open front!\n"; ok = false; }
    if (ceilNearRed.x <= ceilNearRed.y * 1.25f) { std::cerr << "[FAIL] Weak red multi-bounce on ceiling!\n"; ok = false; }
    if (ceilNearGreen.y <= ceilNearGreen.x * 1.25f) { std::cerr << "[FAIL] Weak green multi-bounce on ceiling!\n"; ok = false; }
    if (floorCornerAO >= floorFrontAO) { std::cerr << "[FAIL] Lightmap contact AO did not darken corner!\n"; ok = false; }
    if (cubeFaceNX.x <= cubeFaceNX.y * 1.20f || cubeFacePX.y <= cubeFacePX.x * 1.20f) {
        std::cerr << "[FAIL] 6-Face Ambient Cube directional bleed failed!\n"; ok = false;
    }
    if (cornerVertAO >= 0.60f || openVertAO <= 0.85f || openVertSky <= 0.85f) {
        std::cerr << "[FAIL] Per-vertex contact AO validation failed!\n"; ok = false;
    }

    if (ok) {
        std::printf("[PASS] All GI v2 dual-layer, 5-bounce, 6-face ambient cube & contact AO assertions passed!\n");
        return 0;
    }
    return 1;
}

} // namespace gi2

static void printUsage(const char* prog) {
    std::cout << "Usage:\n"
              << "  " << prog << " <scene.bin> <out_dir> [options]\n"
              << "  " << prog << " --selftest [out_dir] [--threads N]\n\n"
              << "Options:\n"
              << "  --threads N          Worker threads (default: hardware_concurrency)\n"
              << "  --spp N              Override lightmap samples per texel (default 256 if 0)\n"
              << "  --probe-spp N        Override ambient-cube spherical samples (default 128 if 0)\n"
              << "  --bounces N          Override max indirect bounces (default 5 if 0, 1..10)\n"
              << "  --contact-in FILE    Binary vertex list (u32 count + f32[6] pos,nrm) -> contact_ao.bin.gz\n"
              << "  --contact-spp N      Hemisphere rays per contact vertex (default: 80)\n"
              << "  --dilation N         UV seam dilation radius in pixels (default: 12)\n"
              << "  --no-denoise         Disable edge-preserving 3-pass A-Trous denoising\n"
              << "  --preview-ppm        Write tone-mapped sky/bounce/combined PPM previews\n";
}

int main(int argc, char** argv) {
    gi2::BakeOptionsV2 opts;
    opts.numThreads = std::max(1u, std::thread::hardware_concurrency());
    int overrideSpp = -1;
    int overrideProbeSpp = -1;
    int overrideBounces = -1;
    fs::path contactInPath;
    bool selfTest = false;
    std::vector<std::string> positional;

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--selftest") {
            selfTest = true;
        } else if (arg == "--no-denoise") {
            opts.doDenoise = false;
        } else if (arg == "--preview-ppm") {
            opts.writePreviewPPM = true;
        } else if (arg == "--threads" && i + 1 < argc) {
            opts.numThreads = std::max(1u, static_cast<uint32_t>(std::atoi(argv[++i])));
        } else if (arg == "--spp" && i + 1 < argc) {
            overrideSpp = std::atoi(argv[++i]);
        } else if (arg == "--probe-spp" && i + 1 < argc) {
            overrideProbeSpp = std::atoi(argv[++i]);
        } else if (arg == "--bounces" && i + 1 < argc) {
            overrideBounces = std::atoi(argv[++i]);
        } else if (arg == "--contact-in" && i + 1 < argc) {
            contactInPath = argv[++i];
        } else if (arg == "--contact-spp" && i + 1 < argc) {
            opts.contactSpp = std::clamp(static_cast<uint32_t>(std::atoi(argv[++i])), 16u, 512u);
        } else if (arg == "--dilation" && i + 1 < argc) {
            opts.dilationPasses = std::clamp(std::atoi(argv[++i]), 0, 32);
        } else if (arg == "-h" || arg == "--help") {
            printUsage(argv[0]);
            return 0;
        } else {
            positional.push_back(arg);
        }
    }

    if (selfTest) {
        fs::path outDir = positional.empty() ? fs::path("/tmp/gi_v2_selftest") : fs::path(positional[0]);
        return gi2::runSelfTest(outDir, opts.numThreads);
    }

    if (positional.size() < 2) {
        printUsage(argv[0]);
        return 1;
    }

    fs::path scenePath = positional[0];
    fs::path outDir = positional[1];

    std::ifstream in(scenePath, std::ios::binary);
    if (!in) {
        std::cerr << "Error: cannot open scene file: " << scenePath << "\n";
        return 1;
    }

    gi2::SceneHeader hdr{};
    in.read(reinterpret_cast<char*>(&hdr), sizeof(hdr));
    bool magicOk = (std::memcmp(hdr.magic, "GIB1", 4) == 0 || std::memcmp(hdr.magic, "GIB2", 4) == 0);
    if (!in || !magicOk || (hdr.version != 1 && hdr.version != 2)) {
        std::cerr << "Error: invalid GIB1/GIB2 header in " << scenePath << "\n";
        return 1;
    }

    if (overrideSpp > 0) hdr.lmSamples = static_cast<uint32_t>(overrideSpp);
    if (overrideProbeSpp > 0) hdr.probeSamples = static_cast<uint32_t>(overrideProbeSpp);
    if (overrideBounces > 0) hdr.maxBounces = static_cast<uint32_t>(overrideBounces);

    std::vector<gi2::TriRecord> tris(hdr.triCount);
    if (hdr.triCount > 0) {
        in.read(reinterpret_cast<char*>(tris.data()), static_cast<std::streamsize>(sizeof(gi2::TriRecord) * hdr.triCount));
        if (!in) {
            std::cerr << "Error: truncated triangle array in " << scenePath << "\n";
            return 1;
        }
    }

    std::vector<gi2::ContactVertInput> contactVerts;
    if (!contactInPath.empty()) {
        std::ifstream cin(contactInPath, std::ios::binary);
        if (!cin) {
            std::cerr << "Error: cannot open contact-in file: " << contactInPath << "\n";
            return 1;
        }
        uint32_t vCount = 0;
        cin.read(reinterpret_cast<char*>(&vCount), sizeof(vCount));
        if (!cin) {
            std::cerr << "Error: truncated count in contact-in file: " << contactInPath << "\n";
            return 1;
        }
        contactVerts.resize(vCount);
        if (vCount > 0) {
            cin.read(reinterpret_cast<char*>(contactVerts.data()), static_cast<std::streamsize>(sizeof(gi2::ContactVertInput) * vCount));
            if (!cin) {
                std::cerr << "Error: truncated vertex array in contact-in file: " << contactInPath << "\n";
                return 1;
            }
        }
    }

    std::printf("[gi_baker_v2] Scene: %u tris | LM %ux%u @ %u spp (%u bounces) | Cube %ux%ux%u @ %u spp | ContactVerts %zu | %u threads\n",
                hdr.triCount, hdr.lmWidth, hdr.lmHeight,
                hdr.lmSamples ? hdr.lmSamples : 256u,
                hdr.maxBounces ? hdr.maxBounces : 5u,
                hdr.probeDims[0], hdr.probeDims[1], hdr.probeDims[2],
                hdr.probeSamples ? hdr.probeSamples : 128u,
                contactVerts.size(), opts.numThreads);

    gi2::BakeStatsV2 stats;
    if (!gi2::runBakeV2(hdr, tris, contactVerts, outDir, opts, stats)) {
        return 1;
    }

    std::printf("[gi_baker_v2] Done in %.2fs (BVH %.2fs | LM %.2fs | Denoise+12px %.2fs | Cube %.2fs | Contact %.2fs)\n",
                stats.totalSeconds, stats.bvhSeconds, stats.lightmapSeconds,
                stats.denoiseSeconds, stats.cubeSeconds, stats.contactSeconds);
    std::printf("  Texels: %u/%u (%.1f%%) | AvgSky (%.3f,%.3f,%.3f) | AvgBounce (%.3f,%.3f,%.3f) | AvgAO %.3f | NaNs: %u\n",
                stats.validTexels, stats.totalTexels,
                100.0 * stats.validTexels / std::max(1u, stats.totalTexels),
                stats.avgSky.x, stats.avgSky.y, stats.avgSky.z,
                stats.avgBounce.x, stats.avgBounce.y, stats.avgBounce.z,
                stats.avgContactAO, stats.nanCount);
    std::printf("  Cube: nudged=%u, filled=%u | Outputs: sky=%.1fKB, bounce=%.1fKB, dirV2=%.1fKB, cube=%.1fKB, contact=%.1fKB -> %s\n",
                stats.nudgedProbes, stats.filledProbes,
                stats.sizeSkyGz / 1024.0, stats.sizeBounceGz / 1024.0,
                stats.sizeDirV2Gz / 1024.0, stats.sizeCubeGz / 1024.0,
                stats.sizeContactGz / 1024.0, outDir.c_str());

    return 0;
}
