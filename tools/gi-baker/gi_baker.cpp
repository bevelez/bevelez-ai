// gi_baker.cpp — 10-Thread C++20 BVH Multi-Bounce Global Illumination Path Tracer
// Bakes HDR indirect irradiance lightmaps (RGBE), dominant bounce direction + AO (RGBA8),
// and 3D volumetric L1 Spherical Harmonics light probes (biased RGBE) with edge-preserving
// A-Trous wavelet denoising and 8-pixel seam gutter dilation.
//
// Build (Apple Silicon / macOS / Linux):
//   clang++ -O3 -std=c++20 -pthread -Wall -Wextra gi_baker.cpp -lz -o gi_baker

#include <algorithm>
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
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include <zlib.h>

namespace fs = std::filesystem;

namespace gi {

static constexpr float kPi = 3.14159265358979323846f;
static constexpr float kInvPi = 1.0f / kPi;
static constexpr float kTwoPi = 2.0f * kPi;

static constexpr uint32_t FLAG_CAST_SHADOW      = 1u << 0;
static constexpr uint32_t FLAG_RECEIVE_LIGHTMAP = 1u << 1;
static constexpr uint32_t FLAG_DOUBLE_SIDED     = 1u << 2;
static constexpr uint32_t FLAG_TRANSMISSIVE     = 1u << 3;

// ============================================================================
// Binary Format Structs (Little-Endian, Packed)
// ============================================================================
#pragma pack(push, 1)
struct SceneHeader {
    char     magic[4];         // 'G', 'I', 'B', '1'
    uint32_t version;          // 1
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

struct ProbeFileHeader {
    char     magic[4];     // 'G', 'I', 'P', '1'
    uint32_t version;      // 1
    uint32_t dimX;
    uint32_t dimY;
    uint32_t dimZ;
    float    probeMin[3];
    float    probeMax[3];
    uint32_t encoding;     // 1 = 4 blocks of biased Ward RGBE: c0, c1x+2*c0, c1y+2*c0, c1z+2*c0
};
static_assert(sizeof(ProbeFileHeader) == 48, "ProbeFileHeader must be 48 bytes");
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
inline Vec3 clampV(const Vec3& v, const Vec3& lo, const Vec3& hi) {
    return {std::clamp(v.x, lo.x, hi.x), std::clamp(v.y, lo.y, hi.y), std::clamp(v.z, lo.z, hi.z)};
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

// ============================================================================
// PCG32 Fast Deterministic PRNG & Low-Discrepancy Sampling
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

// Duff et al. 2017 branchless orthonormal basis
inline void buildONB(const Vec3& n, Vec3& t, Vec3& b) {
    float sign = std::copysign(1.0f, n.z);
    float a = -1.0f / (sign + n.z);
    float bb = n.x * n.y * a;
    t = Vec3(1.0f + sign * n.x * n.x * a, sign * bb, -sign * n.x);
    b = Vec3(bb, sign + n.y * n.y * a, -n.y);
}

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

inline float frac(float x) {
    return x - std::floor(x);
}

// ============================================================================
// Ward RGBE Encoding (lossless shared exponent HDR in 4 bytes)
// ============================================================================
inline void encodeRGBE(const Vec3& c, uint8_t out[4]) {
    Vec3 v = sanitizeNonNeg(c);
    float m = maxComp(v);
    if (m < 1e-32f) {
        out[0] = out[1] = out[2] = out[3] = 0;
        return;
    }
    int e = 0;
    float mant = std::frexp(m, &e); // m = mant * 2^e, mant in [0.5, 1.0)
    int expByte = e + 128;
    if (expByte <= 0) {
        out[0] = out[1] = out[2] = out[3] = 0;
        return;
    }
    if (expByte > 255) {
        out[0] = out[1] = out[2] = 255;
        out[3] = 255;
        return;
    }
    float scale = (mant * 256.0f) / m;
    out[0] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.x * scale + 0.5f), 0, 255));
    out[1] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.y * scale + 0.5f), 0, 255));
    out[2] = static_cast<uint8_t>(std::clamp(static_cast<int>(v.z * scale + 0.5f), 0, 255));
    out[3] = static_cast<uint8_t>(expByte);
}

inline Vec3 decodeRGBE(const uint8_t in[4]) {
    if (in[3] == 0) return Vec3(0.0f);
    float f = std::ldexp(1.0f, static_cast<int>(in[3]) - (128 + 8));
    return Vec3(in[0] * f, in[1] * f, in[2] * f);
}

// ============================================================================
// Gzip File Writer (RFC 1952 compatible with browser DecompressionStream('gzip'))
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

    // Handle >4GB defensively (though lightmaps are megabytes)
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
// Fast Triangle & 32-Byte Binned-SAH BVH
// ============================================================================
struct Triangle {
    Vec3 v0, e1, e2;      // precomputed edges for Moller-Trumbore
    Vec3 n0, n1, n2;
    Vec3 geomNormal;
    Vec2 uv0, uv1, uv2;
    Vec3 albedo;
    Vec3 emissive;
    uint32_t flags = 0;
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
    std::vector<Triangle> tris;
    AABB sceneBounds;
    float sceneDiag = 10.0f;
    float rayEps = 1e-4f;

    void build(std::vector<Triangle>&& inputTris) {
        tris.clear();
        nodes.clear();
        if (inputTris.empty()) return;

        const uint32_t n = static_cast<uint32_t>(inputTris.size());
        std::vector<uint32_t> indices(n);
        std::vector<AABB> triBounds(n);
        std::vector<Vec3> triCentroids(n);

        sceneBounds = AABB{};
        for (uint32_t i = 0; i < n; ++i) {
            indices[i] = i;
            const auto& t = inputTris[i];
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

            // Evaluate 12-bin SAH across all 3 axes
            float parentArea = std::max(nodeBox.surfaceArea(), 1e-12f);
            float bestCost = static_cast<float>(task.count); // leaf cost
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

            // Fallback median split if SAH produced degenerate partition on a large node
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

        // Reorder triangles into contiguous BVH leaf layout for cache locality
        tris.resize(n);
        for (uint32_t i = 0; i < n; ++i) {
            tris[i] = inputTris[indices[i]];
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

    static inline bool intersectTri(const Triangle& tri, const Ray& ray, float maxT, float& tOut, float& uOut, float& vOut) {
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
                    if (intersectTri(tris[i], ray, hit.t, t, u, v)) {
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

    // Shadow ray transmittance with early-out on opaque casters and colored transmission
    // through FLAG_TRANSMISSIVE surfaces (foliage, shoji paper, stained glass).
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
                    const Triangle& tri = tris[i];
                    if ((tri.flags & FLAG_CAST_SHADOW) == 0) continue;
                    float t, u, v;
                    if (intersectTri(tri, ray, ray.tMax, t, u, v)) {
                        if ((tri.flags & FLAG_TRANSMISSIVE) == 0) {
                            return Vec3(0.0f); // immediate early-out on opaque caster!
                        }
                        // Colored leaf / shoji / stained glass shadow transmission
                        transmittance *= clampV(tri.albedo * 0.45f, 0.03f, 0.85f);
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
// Scene Environment & Path Tracer
// ============================================================================
struct LightingEnv {
    Vec3 sunDir;
    Vec3 sunRadiance;
    Vec3 skyZenith;
    Vec3 skyHorizon;
    Vec3 skyGround;
    float sunAngularRadius = 0.025f;
    float maxClampRadiance = 40.0f;
    float aoDist = 2.5f;

    Vec3 evalSky(const Vec3& dir) const {
        float y = dir.y;
        Vec3 sky;
        if (y >= 0.0f) {
            float t = std::pow(std::clamp(y, 0.0f, 1.0f), 0.55f);
            sky = mixV(skyHorizon, skyZenith, t);
            // Subtle analytical Mie sky halo (no hard direct sun disc; real-time sun handles direct)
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

// Traces a single indirect radiance path starting from origin along dir1 (bounce 1..maxBounces).
// Returns incoming radiance L_in along -dir1 (and sets firstHitDist for contact AO).
inline Vec3 traceIndirectPath(
    const BVH& bvh,
    const LightingEnv& env,
    const Vec3& startOrigin,
    const Vec3& dir1,
    uint32_t ignoreTri,
    uint32_t maxBounces,
    RNG& rng,
    float& firstHitDist,
    bool& firstHitBackface
) {
    Vec3 radiance(0.0f);
    Vec3 throughput(1.0f);
    Vec3 rayOrigin = startOrigin;
    Vec3 rayDir = dir1;
    uint32_t curIgnore = ignoreTri;
    firstHitDist = 1e30f;
    firstHitBackface = false;

    for (uint32_t bounce = 1; bounce <= maxBounces; ++bounce) {
        Ray ray(rayOrigin, rayDir, 0.0f, 1e30f);
        HitInfo hit;
        if (!bvh.traceClosest(ray, hit, curIgnore)) {
            radiance += throughput * env.evalSky(rayDir);
            break;
        }

        if (bounce == 1) {
            firstHitDist = hit.t;
        }

        const Triangle& tri = bvh.tris[hit.triIdx];
        float w = 1.0f - hit.u - hit.v;
        Vec3 hitPos = ray.origin + ray.dir * hit.t;
        Vec3 shadingN = normalize(tri.n0 * w + tri.n1 * hit.u + tri.n2 * hit.v);
        Vec3 geomN = tri.geomNormal;

        bool isDoubleSided = (tri.flags & FLAG_DOUBLE_SIDED) != 0;
        bool isTransmissive = (tri.flags & FLAG_TRANSMISSIVE) != 0;
        bool hitFront = dot(geomN, ray.dir) < 0.0f;

        if (!hitFront) {
            if (isDoubleSided || isTransmissive) {
                geomN = -geomN;
                shadingN = -shadingN;
            } else {
                // Hit interior backface of a solid opaque surface
                if (bounce == 1) firstHitBackface = true;
                break;
            }
        }
        if (dot(shadingN, geomN) < 0.0f) {
            shadingN = geomN;
        }

        // Emissive contribution
        if (maxComp(tri.emissive) > 0.0f) {
            radiance += throughput * tri.emissive;
        }

        Vec3 albedo = clampV(tri.albedo, 0.0f, 0.98f);
        Vec3 offsetPos = hitPos + geomN * bvh.rayEps;

        // Next-Event Estimation (Direct Sun Bounce) at EVERY bounce 1..maxBounces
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
                    radiance += contrib;
                }
            }

            // Back-lit translucent sun transmission for foliage / shoji / stained glass
            if (isTransmissive) {
                float backNdl = dot(-shadingN, sunSampleDir);
                if (backNdl > 0.0f) {
                    Vec3 backOffsetPos = hitPos - geomN * bvh.rayEps;
                    Ray backShadowRay(backOffsetPos, sunSampleDir, 0.0f, 1e30f);
                    Vec3 vis = bvh.traceShadowTransmittance(backShadowRay, hit.triIdx);
                    if (maxComp(vis) > 0.0f) {
                        Vec3 contrib = throughput * (albedo * (0.35f * kInvPi)) * env.sunRadiance * vis * backNdl;
                        radiance += contrib;
                    }
                }
            }
        }

        if (bounce == maxBounces) break;

        // Energy-conserving diffuse bounce throughput (clamped <= 0.85)
        Vec3 bounceRho = clampV(albedo, 0.0f, 0.85f);
        throughput *= bounceRho;

        // Russian Roulette after bounce 2
        if (bounce >= 2) {
            float pSurvive = std::clamp(maxComp(throughput), 0.05f, 0.95f);
            if (rng.nextFloat() > pSurvive) break;
            throughput *= (1.0f / pSurvive);
        }

        // Next cosine-weighted hemisphere direction (with 25% transmission for leaves/paper)
        bool transmit = isTransmissive && (rng.nextFloat() < 0.25f);
        Vec3 hemiN = transmit ? -shadingN : shadingN;
        rayDir = sampleCosineHemisphere(rng.nextFloat(), rng.nextFloat(), hemiN);
        rayOrigin = hitPos + (transmit ? -geomN : geomN) * bvh.rayEps;
        curIgnore = hit.triIdx;
    }

    // Guard against NaN/Inf and extreme RR fireflies
    radiance = sanitizeNonNeg(radiance);
    float m = maxComp(radiance);
    if (m > env.maxClampRadiance * 2.0f) {
        radiance *= (env.maxClampRadiance * 2.0f / m);
    }
    return radiance;
}

// ============================================================================
// Conservative UV2 Lightmap Rasterizer
// ============================================================================
struct LightmapTexel {
    Vec3 worldPos;
    Vec3 shadingNormal;
    Vec3 geomNormal;
    uint32_t triIdx = UINT32_MAX;
    uint8_t priority = 0; // 0 = invalid, 1 = conservative edge, 2 = center interior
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

    for (uint32_t ti = 0; ti < static_cast<uint32_t>(bvh.tris.size()); ++ti) {
        const Triangle& tri = bvh.tris[ti];
        if ((tri.flags & FLAG_RECEIVE_LIGHTMAP) == 0) continue;

        Vec2 p0(tri.uv0.x * fw, tri.uv0.y * fh);
        Vec2 p1(tri.uv1.x * fw, tri.uv1.y * fh);
        Vec2 p2(tri.uv2.x * fw, tri.uv2.y * fh);

        // Skip degenerate UV2 triangles
        float area2 = std::abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y));
        if (area2 < 1e-6f) continue;

        int minX = std::max(0, static_cast<int>(std::floor(std::min({p0.x, p1.x, p2.x}))) - 1);
        int maxX = std::min(static_cast<int>(W) - 1, static_cast<int>(std::ceil(std::max({p0.x, p1.x, p2.x}))));
        int minY = std::max(0, static_cast<int>(std::floor(std::min({p0.y, p1.y, p2.y}))) - 1);
        int maxY = std::min(static_cast<int>(H) - 1, static_cast<int>(std::ceil(std::max({p0.y, p1.y, p2.y}))));

        Vec3 v1 = tri.v0 + tri.e1;
        Vec3 v2 = tri.v0 + tri.e2;

        auto writeTexel = [&](int x, int y, float w0, float w1, float w2, uint8_t prio, float quality) {
            LightmapTexel& dst = texels[static_cast<size_t>(y) * W + x];
            if (prio < dst.priority) return;
            if (prio == dst.priority && quality <= dst.bestMinBary) return;

            // Clamp barycentrics strictly inside triangle so worldPos never extrapolates through walls
            w0 = std::max(0.0f, w0);
            w1 = std::max(0.0f, w1);
            w2 = std::max(0.0f, w2);
            float sum = w0 + w1 + w2;
            if (sum <= 1e-8f) { w0 = w1 = w2 = 1.0f / 3.0f; }
            else { float inv = 1.0f / sum; w0 *= inv; w1 *= inv; w2 *= inv; }

            Vec3 wp = tri.v0 * w0 + v1 * w1 + v2 * w2;
            Vec3 sn = normalize(tri.n0 * w0 + tri.n1 * w1 + tri.n2 * w2);
            Vec3 gn = tri.geomNormal;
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

                // Conservative coverage for narrow beams / edge texels:
                // check 4 sub-texel points + proximity to triangle boundary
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
                    // Check if triangle edge passes within half-pixel box of texel center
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
// Edge-Preserving A-Trous Wavelet Denoiser & 8-Pixel Seam Gutter Dilation
// ============================================================================
struct BakedTexel {
    Vec3 irradiance = Vec3(0.0f);
    Vec3 domDir = Vec3(0.0f, 1.0f, 0.0f);
    float ao = 1.0f;
    uint8_t valid = 0;
};

void denoiseATrous(
    std::vector<BakedTexel>& buf,
    const std::vector<LightmapTexel>& geom,
    uint32_t W,
    uint32_t H,
    float sceneDiag,
    uint32_t numThreads
) {
    static constexpr float h[5] = {1.0f / 16.0f, 1.0f / 4.0f, 3.0f / 8.0f, 1.0f / 4.0f, 1.0f / 16.0f};
    std::vector<BakedTexel> tmp(buf.size());

    float maxWorldDist = std::clamp(sceneDiag * 0.05f, 0.25f, 2.5f);
    float maxWorldDistSq = maxWorldDist * maxWorldDist;
    float sigmaPlane = std::clamp(sceneDiag * 0.008f, 0.03f, 0.25f);
    float invTwoSigmaPlaneSq = 1.0f / (2.0f * sigmaPlane * sigmaPlane);

    const int steps[3] = {1, 2, 4};
    const float sigmaLuma[3] = {1.15f, 0.80f, 0.55f};

    for (int pass = 0; pass < 3; ++pass) {
        int step = steps[pass];
        float sL = sigmaLuma[pass];
        std::atomic<uint32_t> nextRow{0};

        auto worker = [&]() {
            while (true) {
                uint32_t y0 = nextRow.fetch_add(16, std::memory_order_relaxed);
                if (y0 >= H) break;
                uint32_t y1 = std::min(H, y0 + 16);

                for (uint32_t y = y0; y < y1; ++y) {
                    for (uint32_t x = 0; x < W; ++x) {
                        size_t idx = static_cast<size_t>(y) * W + x;
                        const BakedTexel& center = buf[idx];
                        if (!center.valid) {
                            tmp[idx] = center;
                            continue;
                        }
                        const LightmapTexel& gCenter = geom[idx];
                        float cLuma = luma(center.irradiance);
                        float invLumaScale = 1.0f / (sL * (cLuma + 0.25f));

                        Vec3 sumIrr(0.0f);
                        Vec3 sumDir(0.0f);
                        float sumAO = 0.0f;
                        float sumW = 0.0f;

                        for (int dy = -2; dy <= 2; ++dy) {
                            int ny = static_cast<int>(y) + dy * step;
                            if (ny < 0 || ny >= static_cast<int>(H)) continue;
                            float ky = h[dy + 2];

                            for (int dx = -2; dx <= 2; ++dx) {
                                int nx = static_cast<int>(x) + dx * step;
                                if (nx < 0 || nx >= static_cast<int>(W)) continue;

                                size_t nIdx = static_cast<size_t>(ny) * W + nx;
                                const BakedTexel& nb = buf[nIdx];
                                if (!nb.valid) continue;

                                float w = ky * h[dx + 2];
                                if (dx != 0 || dy != 0) {
                                    const LightmapTexel& gNb = geom[nIdx];
                                    float ndot = dot(gCenter.shadingNormal, gNb.shadingNormal);
                                    if (ndot < 0.75f) continue;

                                    Vec3 dp = gNb.worldPos - gCenter.worldPos;
                                    float d2 = lengthSq(dp);
                                    if (d2 > maxWorldDistSq) continue;

                                    float planeDist = std::abs(dot(dp, gCenter.shadingNormal));
                                    float wN = std::pow(ndot, 16.0f);
                                    float wP = std::exp(-(planeDist * planeDist) * invTwoSigmaPlaneSq);
                                    float dL = std::abs(luma(nb.irradiance) - cLuma);
                                    float wC = std::exp(-dL * invLumaScale);
                                    w *= wN * wP * wC;
                                }

                                sumIrr += nb.irradiance * w;
                                sumDir += nb.domDir * w;
                                sumAO += nb.ao * w;
                                sumW += w;
                            }
                        }

                        BakedTexel out = center;
                        if (sumW > 1e-8f) {
                            float invW = 1.0f / sumW;
                            out.irradiance = sumIrr * invW;
                            out.ao = std::clamp(sumAO * invW, 0.0f, 1.0f);
                            float dLen = length(sumDir);
                            out.domDir = (dLen > 1e-6f) ? (sumDir / dLen) : gCenter.shadingNormal;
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

void dilateGutters(std::vector<BakedTexel>& buf, uint32_t W, uint32_t H, int passes = 8) {
    static constexpr int ox[8] = {-1, 0, 1, -1, 1, -1, 0, 1};
    static constexpr int oy[8] = {-1, -1, -1, 0, 0, 1, 1, 1};
    static constexpr float ow[8] = {0.7071f, 1.0f, 0.7071f, 1.0f, 1.0f, 0.7071f, 1.0f, 0.7071f};

    std::vector<BakedTexel> next = buf;
    for (int p = 0; p < passes; ++p) {
        bool anyFilled = false;
        for (uint32_t y = 0; y < H; ++y) {
            for (uint32_t x = 0; x < W; ++x) {
                size_t idx = static_cast<size_t>(y) * W + x;
                if (buf[idx].valid) {
                    next[idx] = buf[idx];
                    continue;
                }

                Vec3 sumIrr(0.0f);
                Vec3 sumDir(0.0f);
                float sumAO = 0.0f;
                float sumW = 0.0f;

                for (int k = 0; k < 8; ++k) {
                    int nx = static_cast<int>(x) + ox[k];
                    int ny = static_cast<int>(y) + oy[k];
                    if (nx < 0 || nx >= static_cast<int>(W) || ny < 0 || ny >= static_cast<int>(H)) continue;
                    const BakedTexel& nb = buf[static_cast<size_t>(ny) * W + nx];
                    if (!nb.valid) continue;
                    float w = ow[k];
                    sumIrr += nb.irradiance * w;
                    sumDir += nb.domDir * w;
                    sumAO += nb.ao * w;
                    sumW += w;
                }

                if (sumW > 0.0f) {
                    float invW = 1.0f / sumW;
                    next[idx].irradiance = sumIrr * invW;
                    float dl = length(sumDir);
                    next[idx].domDir = (dl > 1e-6f) ? (sumDir / dl) : Vec3(0.0f, 1.0f, 0.0f);
                    next[idx].ao = std::clamp(sumAO * invW, 0.0f, 1.0f);
                    next[idx].valid = 1;
                    anyFilled = true;
                } else {
                    next[idx] = buf[idx];
                }
            }
        }
        buf.swap(next);
        if (!anyFilled) break;
    }
}

// ============================================================================
// 3D Volumetric L1 Spherical Harmonics Light Probes
// ============================================================================
struct SHProbe {
    Vec3 c0 = Vec3(0.0f);
    Vec3 cx = Vec3(0.0f);
    Vec3 cy = Vec3(0.0f);
    Vec3 cz = Vec3(0.0f);
    uint8_t valid = 0;
};

struct BakeStats {
    uint32_t triCount = 0;
    uint32_t validTexels = 0;
    uint32_t totalTexels = 0;
    uint32_t nudgedProbes = 0;
    uint32_t filledProbes = 0;
    uint32_t nanCount = 0;
    uint32_t threads = 1;
    double bvhSeconds = 0.0;
    double lightmapSeconds = 0.0;
    double denoiseSeconds = 0.0;
    double probeSeconds = 0.0;
    double totalSeconds = 0.0;
    Vec3 avgIrradiance = Vec3(0.0f);
    Vec3 maxIrradiance = Vec3(0.0f);
    size_t sizeIrrGz = 0;
    size_t sizeDirGz = 0;
    size_t sizeProbesGz = 0;
};

// Fibonacci sphere direction helper
inline Vec3 fibonacciSphere(uint32_t i, uint32_t n, float rotPhi, float jitterZ) {
    static constexpr float kGoldenAngle = 2.39996322972865332f;
    float y = 1.0f - (2.0f * (static_cast<float>(i) + jitterZ) / static_cast<float>(n));
    y = std::clamp(y, -1.0f, 1.0f);
    float r = std::sqrt(std::max(0.0f, 1.0f - y * y));
    float theta = kGoldenAngle * static_cast<float>(i) + rotPhi;
    return Vec3(std::cos(theta) * r, y, std::sin(theta) * r);
}

bool runBake(
    const SceneHeader& hdr,
    const std::vector<TriRecord>& rawTris,
    const fs::path& outDir,
    uint32_t numThreads,
    bool doDenoise,
    bool writePreviewPPM,
    BakeStats& stats,
    std::vector<BakedTexel>* outLightmap = nullptr,
    std::vector<SHProbe>* outProbes = nullptr
) {
    auto tTotalStart = std::chrono::steady_clock::now();
    stats = BakeStats{};
    stats.triCount = static_cast<uint32_t>(rawTris.size());
    stats.threads = std::max(1u, numThreads);

    // 1. Convert triangles & build BVH
    auto tBvhStart = std::chrono::steady_clock::now();
    std::vector<Triangle> buildTris;
    buildTris.reserve(rawTris.size());
    for (const auto& r : rawTris) {
        Vec3 v0(r.v0), v1(r.v1), v2(r.v2);
        Vec3 e1 = v1 - v0;
        Vec3 e2 = v2 - v0;
        Vec3 gnRaw = cross(e1, e2);
        if (lengthSq(gnRaw) < 1e-16f) continue; // skip zero-area degenerate tris
        Vec3 gn = normalize(gnRaw);

        Triangle t;
        t.v0 = v0;
        t.e1 = e1;
        t.e2 = e2;
        t.geomNormal = gn;
        Vec3 n0(r.n0), n1(r.n1), n2(r.n2);
        t.n0 = (lengthSq(n0) > 1e-10f) ? normalize(n0) : gn;
        t.n1 = (lengthSq(n1) > 1e-10f) ? normalize(n1) : gn;
        t.n2 = (lengthSq(n2) > 1e-10f) ? normalize(n2) : gn;
        t.uv0 = {r.uv0[0], r.uv0[1]};
        t.uv1 = {r.uv1[0], r.uv1[1]};
        t.uv2 = {r.uv2[0], r.uv2[1]};
        t.albedo = sanitizeNonNeg(Vec3(r.albedo));
        t.emissive = sanitizeNonNeg(Vec3(r.emissive));
        t.flags = r.flags;
        buildTris.push_back(t);
    }

    BVH bvh;
    bvh.build(std::move(buildTris));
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
    env.maxClampRadiance = std::max(25.0f, envScale * 8.0f);
    env.aoDist = std::clamp(bvh.sceneDiag * 0.08f, 1.0f, 3.5f);

    // 2. Rasterize UV2 lightmap texels
    const uint32_t W = hdr.lmWidth;
    const uint32_t H = hdr.lmHeight;
    const uint32_t spp = std::max(1u, hdr.lmSamples);
    const uint32_t maxBounces = std::clamp(hdr.maxBounces, 1u, 8u);
    stats.totalTexels = W * H;

    auto tLmStart = std::chrono::steady_clock::now();
    std::vector<LightmapTexel> geomTexels;
    rasterizeLightmapTexels(bvh, W, H, geomTexels);

    std::vector<BakedTexel> baked(static_cast<size_t>(W) * H);
    uint32_t validCount = 0;
    for (const auto& gt : geomTexels) {
        if (gt.priority > 0) validCount++;
    }
    stats.validTexels = validCount;

    // 3. Multi-threaded tile-based lightmap path tracing
    static constexpr uint32_t kTile = 16;
    const uint32_t tilesX = (W + kTile - 1) / kTile;
    const uint32_t tilesY = (H + kTile - 1) / kTile;
    const uint32_t totalTiles = tilesX * tilesY;
    std::atomic<uint32_t> nextTile{0};

    // R2 quasi-random golden sequence constants for stratified hemisphere sampling
    static constexpr float kR2A1 = 0.75487766624669276f;
    static constexpr float kR2A2 = 0.56984029099805327f;

    auto lmWorker = [&](uint32_t /*tid*/) {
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

                    uint64_t seed = (static_cast<uint64_t>(y) * 1315423911ULL) ^ (static_cast<uint64_t>(x) * 2654435761ULL) ^ 0x9e3779b97f4a7c15ULL;
                    RNG rng(seed, idx + 1ULL);
                    float rx0 = rng.nextFloat();
                    float ry0 = rng.nextFloat();

                    Vec3 startOrigin = gt.worldPos + gt.geomNormal * bvh.rayEps;
                    Vec3 radSum(0.0f);
                    Vec3 domDirSum(0.0f);
                    float aoSum = 0.0f;

                    for (uint32_t s = 0; s < spp; ++s) {
                        float u1 = frac(rx0 + static_cast<float>(s + 1) * kR2A1);
                        float u2 = frac(ry0 + static_cast<float>(s + 1) * kR2A2);
                        Vec3 dir1 = sampleCosineHemisphere(u1, u2, gt.shadingNormal);

                        // Prevent grazing rays from dipping under geometric plane
                        if (dot(dir1, gt.geomNormal) <= 0.002f) {
                            dir1 = normalize(dir1 + gt.geomNormal * 0.05f);
                        }

                        float hitDist = 1e30f;
                        bool hitBack = false;
                        Vec3 L = traceIndirectPath(bvh, env, startOrigin, dir1, gt.triIdx, maxBounces, rng, hitDist, hitBack);
                        radSum += L;

                        float w = luma(L) + 1e-4f;
                        domDirSum += dir1 * w;

                        // Smooth local contact / hemisphere ambient occlusion
                        float tNorm = std::clamp(hitDist / env.aoDist, 0.0f, 1.0f);
                        aoSum += tNorm * tNorm * (3.0f - 2.0f * tNorm); // smoothstep(0, aoDist, hitDist)
                    }

                    // Cosine-weighted estimator: E_indirect = PI * (1/N) * sum(L_in)
                    float invSpp = 1.0f / static_cast<float>(spp);
                    BakedTexel bt;
                    bt.irradiance = sanitizeNonNeg(radSum * (kPi * invSpp));
                    bt.ao = std::clamp(aoSum * invSpp, 0.0f, 1.0f);
                    float dLen = length(domDirSum);
                    Vec3 dDir = (dLen > 1e-6f) ? (domDirSum / dLen) : gt.shadingNormal;
                    // Keep dominant direction slightly above tangent plane for clean bump ratio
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
        for (uint32_t t = 0; t < stats.threads; ++t) workers.emplace_back(lmWorker, t);
        for (auto& th : workers) th.join();
    }
    auto tLmEnd = std::chrono::steady_clock::now();
    stats.lightmapSeconds = std::chrono::duration<double>(tLmEnd - tLmStart).count();

    // 4. Edge-Preserving A-Trous Denoise + 8-Pixel Seam Gutter Dilation
    auto tDenStart = std::chrono::steady_clock::now();
    if (doDenoise && validCount > 0) {
        denoiseATrous(baked, geomTexels, W, H, bvh.sceneDiag, stats.threads);
    }
    if (validCount > 0) {
        dilateGutters(baked, W, H, 8);
    }
    auto tDenEnd = std::chrono::steady_clock::now();
    stats.denoiseSeconds = std::chrono::duration<double>(tDenEnd - tDenStart).count();

    // Compute lightmap stats over originally valid texels
    Vec3 sumIrr(0.0f);
    Vec3 maxIrr(0.0f);
    uint32_t nanCnt = 0;
    for (size_t i = 0; i < baked.size(); ++i) {
        if (!isFiniteV(baked[i].irradiance) || !isFiniteV(baked[i].domDir) || !std::isfinite(baked[i].ao)) {
            nanCnt++;
            baked[i].irradiance = Vec3(0.0f);
            baked[i].domDir = Vec3(0.0f, 1.0f, 0.0f);
            baked[i].ao = 1.0f;
        }
        if (geomTexels[i].priority > 0) {
            sumIrr += baked[i].irradiance;
            maxIrr = maxV(maxIrr, baked[i].irradiance);
        }
    }
    stats.avgIrradiance = (validCount > 0) ? (sumIrr / static_cast<float>(validCount)) : Vec3(0.0f);
    stats.maxIrradiance = maxIrr;
    stats.nanCount = nanCnt;

    // 5. 3D Volumetric L1 Spherical Harmonics Light Probes
    auto tPrbStart = std::chrono::steady_clock::now();
    const uint32_t pdX = std::max(1u, hdr.probeDims[0]);
    const uint32_t pdY = std::max(1u, hdr.probeDims[1]);
    const uint32_t pdZ = std::max(1u, hdr.probeDims[2]);
    const uint32_t totalProbes = pdX * pdY * pdZ;
    const uint32_t pSpp = std::max(16u, hdr.probeSamples);

    Vec3 pMin(hdr.probeMin);
    Vec3 pMax(hdr.probeMax);
    Vec3 pSpan = maxV(pMax - pMin, Vec3(1e-3f));
    Vec3 pStep(pSpan.x / pdX, pSpan.y / pdY, pSpan.z / pdZ);
    float nudgeMargin = std::clamp(std::min({pStep.x, pStep.y, pStep.z}) * 0.12f, 0.04f, 0.25f);

    std::vector<SHProbe> probes(totalProbes);
    std::atomic<uint32_t> nextProbe{0};
    std::atomic<uint32_t> nudgedCount{0};

    auto checkInsideSolid = [&](const Vec3& pos, Vec3& outNudgePos) -> int {
        // Returns: 0 = open air, 1 = nudged outside, 2 = deeply enclosed/invalid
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
                const Triangle& tri = bvh.tris[h.triIdx];
                bool dbl = (tri.flags & (FLAG_DOUBLE_SIDED | FLAG_TRANSMISSIVE)) != 0;
                if (!dbl && dot(tri.geomNormal, d) > 0.0f) {
                    backfaceHits++;
                    if (h.t < nearestBackT) {
                        nearestBackT = h.t;
                        nearestBackPos = pos + d * h.t;
                        nearestBackN = tri.geomNormal; // points outward from solid wall!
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
            // Verify candidate is now open air
            uint32_t candBack = 0;
            for (uint32_t i = 0; i < 14; ++i) {
                Vec3 d = fibonacciSphere(i, 14, 1.13f, 0.5f);
                Ray r(cand, d, 0.0f, 1e30f);
                HitInfo h;
                if (bvh.traceClosest(r, h)) {
                    const Triangle& tri = bvh.tris[h.triIdx];
                    bool dbl = (tri.flags & (FLAG_DOUBLE_SIDED | FLAG_TRANSMISSIVE)) != 0;
                    if (!dbl && dot(tri.geomNormal, d) > 0.0f) candBack++;
                }
            }
            if (candBack * 100 < 14 * 35) {
                outNudgePos = cand;
                return 1;
            }
        }
        return 2;
    };

    auto probeWorker = [&](uint32_t /*tid*/) {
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
                probes[pIdx].valid = 0;
                continue;
            }
            if (status == 1) {
                nudgedCount.fetch_add(1, std::memory_order_relaxed);
            }

            RNG rng(static_cast<uint64_t>(pIdx) * 0x9e3779b97f4a7c15ULL ^ 0x517cc1b727220a95ULL, pIdx + 17ULL);
            float rotPhi = rng.nextFloat() * kTwoPi;

            Vec3 c0Sum(0.0f), cxSum(0.0f), cySum(0.0f), czSum(0.0f);
            uint32_t validRays = 0;

            for (uint32_t s = 0; s < pSpp; ++s) {
                Vec3 dir = fibonacciSphere(s, pSpp, rotPhi, rng.nextFloat());
                float hitDist = 1e30f;
                bool hitBack = false;
                Vec3 L = traceIndirectPath(bvh, env, tracePos, dir, UINT32_MAX, maxBounces, rng, hitDist, hitBack);
                if (hitBack) continue; // ignore stray backface rays
                validRays++;
                c0Sum += L * kPi;
                cxSum += L * (kTwoPi * dir.x);
                cySum += L * (kTwoPi * dir.y);
                czSum += L * (kTwoPi * dir.z);
            }

            if (validRays == 0) {
                probes[pIdx].valid = 0;
                continue;
            }

            float invR = 1.0f / static_cast<float>(validRays);
            SHProbe pr;
            pr.c0 = sanitizeNonNeg(c0Sum * invR);
            Vec3 lim = pr.c0 * 2.0f;
            pr.cx = clampV(cxSum * invR, -lim, lim);
            pr.cy = clampV(cySum * invR, -lim, lim);
            pr.cz = clampV(czSum * invR, -lim, lim);
            pr.valid = 1;
            probes[pIdx] = pr;
        }
    };

    {
        std::vector<std::thread> workers;
        workers.reserve(stats.threads);
        for (uint32_t t = 0; t < stats.threads; ++t) workers.emplace_back(probeWorker, t);
        for (auto& th : workers) th.join();
    }
    stats.nudgedProbes = nudgedCount.load();

    // 3D dilation for any probes trapped deeply inside thick solid walls
    uint32_t filledCnt = 0;
    {
        static constexpr int d3[6][3] = {{-1,0,0},{1,0,0},{0,-1,0},{0,1,0},{0,0,-1},{0,0,1}};
        std::vector<SHProbe> nextP = probes;
        for (int pass = 0; pass < 4; ++pass) {
            bool any = false;
            for (uint32_t z = 0; z < pdZ; ++z) {
                for (uint32_t y = 0; y < pdY; ++y) {
                    for (uint32_t x = 0; x < pdX; ++x) {
                        size_t idx = (static_cast<size_t>(z) * pdY + y) * pdX + x;
                        if (probes[idx].valid) { nextP[idx] = probes[idx]; continue; }
                        Vec3 s0(0.0f), sx(0.0f), sy(0.0f), sz(0.0f);
                        int cnt = 0;
                        for (int k = 0; k < 6; ++k) {
                            int nx = static_cast<int>(x) + d3[k][0];
                            int ny = static_cast<int>(y) + d3[k][1];
                            int nz = static_cast<int>(z) + d3[k][2];
                            if (nx < 0 || nx >= static_cast<int>(pdX) ||
                                ny < 0 || ny >= static_cast<int>(pdY) ||
                                nz < 0 || nz >= static_cast<int>(pdZ)) continue;
                            const SHProbe& nb = probes[(static_cast<size_t>(nz) * pdY + ny) * pdX + nx];
                            if (!nb.valid) continue;
                            s0 += nb.c0; sx += nb.cx; sy += nb.cy; sz += nb.cz;
                            cnt++;
                        }
                        if (cnt > 0) {
                            float inv = 1.0f / static_cast<float>(cnt);
                            nextP[idx].c0 = s0 * inv;
                            nextP[idx].cx = sx * inv;
                            nextP[idx].cy = sy * inv;
                            nextP[idx].cz = sz * inv;
                            nextP[idx].valid = 1;
                            filledCnt++;
                            any = true;
                        } else {
                            nextP[idx] = probes[idx];
                        }
                    }
                }
            }
            probes.swap(nextP);
            if (!any) break;
        }
    }
    stats.filledProbes = filledCnt;
    auto tPrbEnd = std::chrono::steady_clock::now();
    stats.probeSeconds = std::chrono::duration<double>(tPrbEnd - tPrbStart).count();

    // 6. Pack & write gzipped outputs
    fs::create_directories(outDir);

    std::vector<uint8_t> irrBytes(static_cast<size_t>(W) * H * 4);
    std::vector<uint8_t> dirBytes(static_cast<size_t>(W) * H * 4);
    for (size_t i = 0; i < baked.size(); ++i) {
        encodeRGBE(baked[i].irradiance, &irrBytes[i * 4]);
        Vec3 d = normalize(baked[i].domDir);
        dirBytes[i * 4 + 0] = static_cast<uint8_t>(std::clamp(static_cast<int>((d.x * 0.5f + 0.5f) * 255.0f + 0.5f), 0, 255));
        dirBytes[i * 4 + 1] = static_cast<uint8_t>(std::clamp(static_cast<int>((d.y * 0.5f + 0.5f) * 255.0f + 0.5f), 0, 255));
        dirBytes[i * 4 + 2] = static_cast<uint8_t>(std::clamp(static_cast<int>((d.z * 0.5f + 0.5f) * 255.0f + 0.5f), 0, 255));
        dirBytes[i * 4 + 3] = static_cast<uint8_t>(std::clamp(static_cast<int>(baked[i].ao * 255.0f + 0.5f), 0, 255));
    }

    if (!writeGzipFile(outDir / "lightmap_irradiance.rgbe.gz", irrBytes.data(), irrBytes.size(), stats.sizeIrrGz)) {
        std::cerr << "Error writing lightmap_irradiance.rgbe.gz\n";
        return false;
    }
    if (!writeGzipFile(outDir / "lightmap_direction.rgba.gz", dirBytes.data(), dirBytes.size(), stats.sizeDirGz)) {
        std::cerr << "Error writing lightmap_direction.rgba.gz\n";
        return false;
    }

    // Pack L1 SH probes: 48-byte GIP1 header + 4 biased-RGBE 3D textures
    const size_t probeBlockBytes = static_cast<size_t>(totalProbes) * 4;
    std::vector<uint8_t> probeBytes(sizeof(ProbeFileHeader) + probeBlockBytes * 4);
    ProbeFileHeader ph{};
    std::memcpy(ph.magic, "GIP1", 4);
    ph.version = 1;
    ph.dimX = pdX; ph.dimY = pdY; ph.dimZ = pdZ;
    ph.probeMin[0] = pMin.x; ph.probeMin[1] = pMin.y; ph.probeMin[2] = pMin.z;
    ph.probeMax[0] = pMax.x; ph.probeMax[1] = pMax.y; ph.probeMax[2] = pMax.z;
    ph.encoding = 1;
    std::memcpy(probeBytes.data(), &ph, sizeof(ProbeFileHeader));

    uint8_t* b0 = probeBytes.data() + sizeof(ProbeFileHeader);
    uint8_t* bx = b0 + probeBlockBytes;
    uint8_t* by = bx + probeBlockBytes;
    uint8_t* bz = by + probeBlockBytes;

    for (uint32_t i = 0; i < totalProbes; ++i) {
        const SHProbe& pr = probes[i];
        Vec3 c0 = sanitizeNonNeg(pr.c0);
        Vec3 bias = c0 * 2.0f;
        encodeRGBE(c0, &b0[i * 4]);
        encodeRGBE(sanitizeNonNeg(pr.cx + bias), &bx[i * 4]);
        encodeRGBE(sanitizeNonNeg(pr.cy + bias), &by[i * 4]);
        encodeRGBE(sanitizeNonNeg(pr.cz + bias), &bz[i * 4]);
    }

    if (!writeGzipFile(outDir / "probes_sh.bin.gz", probeBytes.data(), probeBytes.size(), stats.sizeProbesGz)) {
        std::cerr << "Error writing probes_sh.bin.gz\n";
        return false;
    }

    // Optional tone-mapped PPM preview for quick visual inspection
    if (writePreviewPPM) {
        std::ofstream ppm(outDir / "lightmap_preview.ppm", std::ios::binary);
        if (ppm) {
            ppm << "P6\n" << W << " " << H << "\n255\n";
            // Flip Y so v=1 is at top of image
            for (int y = static_cast<int>(H) - 1; y >= 0; --y) {
                for (uint32_t x = 0; x < W; ++x) {
                    Vec3 c = baked[static_cast<size_t>(y) * W + x].irradiance * kInvPi;
                    // Reinhard + sRGB gamma
                    auto tm = [](float v) -> uint8_t {
                        float mapped = v / (1.0f + v);
                        float g = std::pow(std::clamp(mapped, 0.0f, 1.0f), 1.0f / 2.2f);
                        return static_cast<uint8_t>(std::clamp(static_cast<int>(g * 255.0f + 0.5f), 0, 255));
                    };
                    uint8_t rgb[3] = {tm(c.x), tm(c.y), tm(c.z)};
                    ppm.write(reinterpret_cast<const char*>(rgb), 3);
                }
            }
        }
    }

    auto tTotalEnd = std::chrono::steady_clock::now();
    stats.totalSeconds = std::chrono::duration<double>(tTotalEnd - tTotalStart).count();

    // Write gi_meta.json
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
           << "  \"version\": 1,\n"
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
           << "  \"irradianceUnits\": \"linear_hdr_irradiance_divide_by_pi_for_lambertian\",\n"
           << "  \"files\": {\n"
           << "    \"irradiance\": \"lightmap_irradiance.rgbe.gz\",\n"
           << "    \"direction\": \"lightmap_direction.rgba.gz\",\n"
           << "    \"probes\": \"probes_sh.bin.gz\"\n"
           << "  },\n"
           << "  \"stats\": {\n"
           << "    \"triCount\": " << stats.triCount << ",\n"
           << "    \"validTexels\": " << stats.validTexels << ",\n"
           << "    \"coveragePct\": " << covPct << ",\n"
           << "    \"nudgedProbes\": " << stats.nudgedProbes << ",\n"
           << "    \"filledProbes\": " << stats.filledProbes << ",\n"
           << "    \"nanCount\": " << stats.nanCount << ",\n"
           << "    \"threads\": " << stats.threads << ",\n"
           << "    \"bakeSeconds\": " << stats.totalSeconds << ",\n"
           << "    \"avgIrradiance\": [" << stats.avgIrradiance.x << ", " << stats.avgIrradiance.y << ", " << stats.avgIrradiance.z << "],\n"
           << "    \"maxIrradiance\": [" << stats.maxIrradiance.x << ", " << stats.maxIrradiance.y << ", " << stats.maxIrradiance.z << "],\n"
           << "    \"sizesBytes\": {\n"
           << "      \"irradianceGz\": " << stats.sizeIrrGz << ",\n"
           << "      \"directionGz\": " << stats.sizeDirGz << ",\n"
           << "      \"probesGz\": " << stats.sizeProbesGz << "\n"
           << "    }\n"
           << "  }\n"
           << "}\n";
    }

    if (outLightmap) *outLightmap = std::move(baked);
    if (outProbes) *outProbes = std::move(probes);
    return true;
}

// ============================================================================
// Built-In Cornell Box Self-Test (256x256, 64 spp, 3 bounces, 8x8x8 SH Probes)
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
    std::cout << "[gi_baker] Running built-in Cornell Box self-test (256x256, 64 spp, 3 bounces, 8x8x8 SH probes, "
              << numThreads << " threads)...\n";

    SceneHeader hdr{};
    std::memcpy(hdr.magic, "GIB1", 4);
    hdr.version = 1;
    hdr.lmWidth = 256;
    hdr.lmHeight = 256;
    hdr.lmSamples = 64;
    hdr.maxBounces = 3;
    hdr.probeDims[0] = 8; hdr.probeDims[1] = 8; hdr.probeDims[2] = 8;
    hdr.probeSamples = 64;
    hdr.probeMin[0] = -0.95f; hdr.probeMin[1] = 0.05f; hdr.probeMin[2] = -0.95f;
    hdr.probeMax[0] =  0.95f; hdr.probeMax[1] = 1.95f; hdr.probeMax[2] =  0.95f;

    // Angled golden sun shining through the open front (+Z) onto back wall, floor & red/green walls
    Vec3 sDir = normalize(Vec3(0.0f, 0.42f, 0.91f));
    hdr.sunDir[0] = sDir.x; hdr.sunDir[1] = sDir.y; hdr.sunDir[2] = sDir.z;
    hdr.sunRadiance[0] = 5.5f; hdr.sunRadiance[1] = 5.5f; hdr.sunRadiance[2] = 5.5f;
    hdr.skyZenith[0] = 0.12f; hdr.skyZenith[1] = 0.18f; hdr.skyZenith[2] = 0.28f;
    hdr.skyHorizon[0] = 0.22f; hdr.skyHorizon[1] = 0.24f; hdr.skyHorizon[2] = 0.26f;
    hdr.skyGround[0] = 0.08f; hdr.skyGround[1] = 0.07f; hdr.skyGround[2] = 0.06f;
    hdr.sunAngularRadius = 0.025f;

    std::vector<TriRecord> tris;
    const uint32_t kWallFlags = FLAG_CAST_SHADOW | FLAG_RECEIVE_LIGHTMAP;

    // 3x2 non-overlapping UV2 atlas with generous padding (8px+ at 256)
    auto tileUV = [](int col, int row, Vec2& mn, Vec2& mx) {
        const float cw = 1.0f / 3.0f;
        const float ch = 1.0f / 2.0f;
        const float pad = 0.025f;
        mn = {col * cw + pad, row * ch + pad};
        mx = {(col + 1) * cw - pad, (row + 1) * ch - pad};
    };

    const Vec3 white(0.78f, 0.78f, 0.78f);
    const Vec3 redWall(0.84f, 0.06f, 0.05f);
    const Vec3 greenWall(0.05f, 0.84f, 0.07f);
    const Vec3 zero(0.0f);

    Vec2 uMin, uMax;

    // Tile (0,0): Floor (y = 0, CCW normal +Y), u: x in [-1,1], v: z in [1,-1]
    tileUV(0, 0, uMin, uMax);
    addQuad(tris, {-1,0,1}, {1,0,1}, {1,0,-1}, {-1,0,-1}, {0,1,0}, uMin, uMax, white, zero, kWallFlags);

    // Tile (1,0): Ceiling (y = 2, CCW normal -Y), u: x in [-1,1], v: z in [-1,1]
    tileUV(1, 0, uMin, uMax);
    addQuad(tris, {-1,2,-1}, {1,2,-1}, {1,2,1}, {-1,2,1}, {0,-1,0}, uMin, uMax, white, zero, kWallFlags);

    // Tile (2,0): Back wall (z = -1, CCW normal +Z)
    tileUV(2, 0, uMin, uMax);
    addQuad(tris, {-1,0,-1}, {1,0,-1}, {1,2,-1}, {-1,2,-1}, {0,0,1}, uMin, uMax, white, zero, kWallFlags);

    // Tile (0,1): Left Red wall (x = -1, CCW normal +X)
    tileUV(0, 1, uMin, uMax);
    addQuad(tris, {-1,0,1}, {-1,0,-1}, {-1,2,-1}, {-1,2,1}, {1,0,0}, uMin, uMax, redWall, zero, kWallFlags);

    // Tile (1,1): Right Green wall (x = +1, CCW normal -X)
    tileUV(1, 1, uMin, uMax);
    addQuad(tris, {1,0,-1}, {1,0,1}, {1,2,1}, {1,2,-1}, {-1,0,0}, uMin, uMax, greenWall, zero, kWallFlags);

    // Ceiling bright area light panel (CCW normal -Y, illuminates BOTH red and green walls cleanly!)
    addQuad(tris, {-0.40f, 1.985f, -0.40f}, {0.40f, 1.985f, -0.40f}, {0.40f, 1.985f, 0.40f}, {-0.40f, 1.985f, 0.40f},
            {0,-1,0}, {0,0}, {0,0}, Vec3(0.0f), Vec3(7.0f, 7.0f, 7.0f), FLAG_CAST_SHADOW);

    // Interior white pedestal box (Tile (2,1) top face CCW +Y + outward-facing shadow-casting sides)
    tileUV(2, 1, uMin, uMax);
    addQuad(tris, {-0.30f, 0.55f, 0.30f}, {0.30f, 0.55f, 0.30f}, {0.30f, 0.55f, -0.30f}, {-0.30f, 0.55f, -0.30f},
            {0,1,0}, uMin, uMax, white, zero, kWallFlags);
    // Box sides (outward CCW normals)
    addQuad(tris, {0.30f,0,-0.30f}, {-0.30f,0,-0.30f}, {-0.30f,0.55f,-0.30f}, {0.30f,0.55f,-0.30f}, {0,0,-1}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {-0.30f,0,0.30f}, {0.30f,0,0.30f}, {0.30f,0.55f,0.30f}, {-0.30f,0.55f,0.30f}, {0,0,1}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {-0.30f,0,-0.30f}, {-0.30f,0,0.30f}, {-0.30f,0.55f,0.30f}, {-0.30f,0.55f,-0.30f}, {-1,0,0}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);
    addQuad(tris, {0.30f,0,0.30f}, {0.30f,0,-0.30f}, {0.30f,0.55f,-0.30f}, {0.30f,0.55f,0.30f}, {1,0,0}, {0,0},{0,0}, white, zero, FLAG_CAST_SHADOW);

    hdr.triCount = static_cast<uint32_t>(tris.size());

    BakeStats stats;
    std::vector<BakedTexel> lm;
    std::vector<SHProbe> probes;
    if (!runBake(hdr, tris, outDir, numThreads, true, true, stats, &lm, &probes)) {
        std::cerr << "[FAIL] Bake execution failed!\n";
        return 1;
    }

    // Sample average irradiance inside a UV sub-rectangle of a tile
    auto sampleTileRegion = [&](int col, int row, float rx0, float rx1, float ry0, float ry1) -> Vec3 {
        Vec2 u0, u1;
        tileUV(col, row, u0, u1);
        float px0 = (u0.x + (u1.x - u0.x) * rx0) * hdr.lmWidth;
        float px1 = (u0.x + (u1.x - u0.x) * rx1) * hdr.lmWidth;
        float py0 = (u0.y + (u1.y - u0.y) * ry0) * hdr.lmHeight;
        float py1 = (u0.y + (u1.y - u0.y) * ry1) * hdr.lmHeight;
        Vec3 sum(0.0f);
        int cnt = 0;
        for (int y = static_cast<int>(py0); y < static_cast<int>(py1); ++y) {
            for (int x = static_cast<int>(px0); x < static_cast<int>(px1); ++x) {
                sum += lm[static_cast<size_t>(y) * hdr.lmWidth + x].irradiance;
                cnt++;
            }
        }
        return cnt > 0 ? sum / static_cast<float>(cnt) : Vec3(0.0f);
    };

    // Floor: tile (0,0) — x in [-1,1] maps to u in [0,1]
    Vec3 floorNearRed   = sampleTileRegion(0, 0, 0.05f, 0.22f, 0.25f, 0.75f);
    Vec3 floorNearGreen = sampleTileRegion(0, 0, 0.78f, 0.95f, 0.25f, 0.75f);
    // Ceiling: tile (1,0) — receives ZERO direct sun AND ZERO direct ceiling-light emission! 100% pure bounce!
    Vec3 ceilNearRed    = sampleTileRegion(1, 0, 0.05f, 0.25f, 0.25f, 0.75f);
    Vec3 ceilNearGreen  = sampleTileRegion(1, 0, 0.75f, 0.95f, 0.25f, 0.75f);
    // Sample exposed ceiling strip between center lamp (z in [-0.4, 0.4]) and back wall (z = -1)
    Vec3 ceilExposed    = sampleTileRegion(1, 0, 0.35f, 0.65f, 0.06f, 0.24f);

    // Center 3D SH Probe (ix=4, iy=4, iz=4)
    const SHProbe& midP = probes[(4 * 8 + 4) * 8 + 4];
    // Evaluate probe looking toward left red wall (-X) vs right green wall (+X)
    Vec3 probeLookLeft  = sanitizeNonNeg(midP.c0 - midP.cx);
    Vec3 probeLookRight = sanitizeNonNeg(midP.c0 + midP.cx);

    std::printf("\n=== Cornell Box Multi-Bounce GI Self-Test Results ===\n");
    std::printf("  Threads / Time    : %u threads | %.3fs total (BVH %.3fs, LM %.3fs, Denoise %.3fs, Probes %.3fs)\n",
                stats.threads, stats.totalSeconds, stats.bvhSeconds, stats.lightmapSeconds, stats.denoiseSeconds, stats.probeSeconds);
    std::printf("  Valid Texels      : %u / %u (%.1f%%) | NaNs: %u\n",
                stats.validTexels, stats.totalTexels,
                100.0 * stats.validTexels / std::max(1u, stats.totalTexels), stats.nanCount);
    std::printf("  Output Gzip Sizes : irradiance=%zu B, direction=%zu B, probes=%zu B\n",
                stats.sizeIrrGz, stats.sizeDirGz, stats.sizeProbesGz);
    std::printf("  White Floor (near RED wall)   : R=%.3f  G=%.3f  B=%.3f  (R/G=%.2fx)\n",
                floorNearRed.x, floorNearRed.y, floorNearRed.z, floorNearRed.x / std::max(floorNearRed.y, 1e-4f));
    std::printf("  White Floor (near GREEN wall) : R=%.3f  G=%.3f  B=%.3f  (G/R=%.2fx)\n",
                floorNearGreen.x, floorNearGreen.y, floorNearGreen.z, floorNearGreen.y / std::max(floorNearGreen.x, 1e-4f));
    std::printf("  White Ceiling (near RED wall) : R=%.3f  G=%.3f  B=%.3f  (pure multi-bounce R/G=%.2fx)\n",
                ceilNearRed.x, ceilNearRed.y, ceilNearRed.z, ceilNearRed.x / std::max(ceilNearRed.y, 1e-4f));
    std::printf("  White Ceiling (near GRN wall) : R=%.3f  G=%.3f  B=%.3f  (pure multi-bounce G/R=%.2fx)\n",
                ceilNearGreen.x, ceilNearGreen.y, ceilNearGreen.z, ceilNearGreen.y / std::max(ceilNearGreen.x, 1e-4f));
    std::printf("  White Ceiling (exposed strip) : R=%.3f  G=%.3f  B=%.3f\n",
                ceilExposed.x, ceilExposed.y, ceilExposed.z);
    std::printf("  Center L1 SH Probe (-X red)   : R=%.3f  G=%.3f  B=%.3f\n",
                probeLookLeft.x, probeLookLeft.y, probeLookLeft.z);
    std::printf("  Center L1 SH Probe (+X green) : R=%.3f  G=%.3f  B=%.3f\n",
                probeLookRight.x, probeLookRight.y, probeLookRight.z);

    bool ok = true;
    if (stats.nanCount != 0) { std::cerr << "[FAIL] NaNs detected!\n"; ok = false; }
    if (stats.sizeIrrGz == 0 || stats.sizeDirGz == 0 || stats.sizeProbesGz == 0) { std::cerr << "[FAIL] Empty gzip output!\n"; ok = false; }
    if (ceilNearRed.x <= ceilNearRed.y * 1.25f) { std::cerr << "[FAIL] Weak red bounce on white ceiling!\n"; ok = false; }
    if (ceilNearGreen.y <= ceilNearGreen.x * 1.25f) { std::cerr << "[FAIL] Weak green bounce on white ceiling!\n"; ok = false; }
    if (luma(ceilExposed) < 0.25f) { std::cerr << "[FAIL] Ceiling bounce irradiance too dark!\n"; ok = false; }
    if (probeLookLeft.x <= probeLookLeft.y * 1.15f || probeLookRight.y <= probeLookRight.x * 1.15f) {
        std::cerr << "[FAIL] L1 SH Probe directional color bleed check failed!\n"; ok = false;
    }

    if (ok) {
        std::printf("[PASS] All Cornell Box Multi-Bounce GI & L1 SH assertions passed!\n");
        return 0;
    }
    return 1;
}

} // namespace gi

static void printUsage(const char* prog) {
    std::cout << "Usage:\n"
              << "  " << prog << " <scene.bin> <out_dir> [options]\n"
              << "  " << prog << " --selftest [out_dir] [--threads N]\n\n"
              << "Options:\n"
              << "  --threads N     Worker threads (default: hardware_concurrency)\n"
              << "  --spp N         Override lightmap samples per texel\n"
              << "  --probe-spp N   Override SH probe spherical samples\n"
              << "  --bounces N     Override max indirect bounces (1..8)\n"
              << "  --no-denoise    Disable edge-preserving A-Trous denoising\n"
              << "  --preview-ppm   Also write tone-mapped lightmap_preview.ppm\n";
}

int main(int argc, char** argv) {
    uint32_t hwThreads = std::max(1u, std::thread::hardware_concurrency());
    uint32_t numThreads = hwThreads;
    int overrideSpp = -1;
    int overrideProbeSpp = -1;
    int overrideBounces = -1;
    bool doDenoise = true;
    bool previewPPM = false;
    bool selfTest = false;
    std::vector<std::string> positional;

    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "--selftest") {
            selfTest = true;
        } else if (arg == "--no-denoise") {
            doDenoise = false;
        } else if (arg == "--preview-ppm") {
            previewPPM = true;
        } else if (arg == "--threads" && i + 1 < argc) {
            numThreads = std::max(1u, static_cast<uint32_t>(std::atoi(argv[++i])));
        } else if (arg == "--spp" && i + 1 < argc) {
            overrideSpp = std::atoi(argv[++i]);
        } else if (arg == "--probe-spp" && i + 1 < argc) {
            overrideProbeSpp = std::atoi(argv[++i]);
        } else if (arg == "--bounces" && i + 1 < argc) {
            overrideBounces = std::atoi(argv[++i]);
        } else if (arg == "-h" || arg == "--help") {
            printUsage(argv[0]);
            return 0;
        } else {
            positional.push_back(arg);
        }
    }

    if (selfTest) {
        fs::path outDir = positional.empty() ? fs::path("selftest_out") : fs::path(positional[0]);
        return gi::runSelfTest(outDir, numThreads);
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

    gi::SceneHeader hdr{};
    in.read(reinterpret_cast<char*>(&hdr), sizeof(hdr));
    if (!in || std::memcmp(hdr.magic, "GIB1", 4) != 0 || hdr.version != 1) {
        std::cerr << "Error: invalid GIB1 header in " << scenePath << "\n";
        return 1;
    }

    if (overrideSpp > 0) hdr.lmSamples = static_cast<uint32_t>(overrideSpp);
    if (overrideProbeSpp > 0) hdr.probeSamples = static_cast<uint32_t>(overrideProbeSpp);
    if (overrideBounces > 0) hdr.maxBounces = static_cast<uint32_t>(overrideBounces);

    std::vector<gi::TriRecord> tris(hdr.triCount);
    if (hdr.triCount > 0) {
        in.read(reinterpret_cast<char*>(tris.data()), static_cast<std::streamsize>(sizeof(gi::TriRecord) * hdr.triCount));
        if (!in) {
            std::cerr << "Error: truncated triangle array in " << scenePath << " (expected " << hdr.triCount << " tris)\n";
            return 1;
        }
    }

    std::printf("[gi_baker] Scene: %u tris | LM %ux%u @ %u spp (%u bounces) | Probes %ux%ux%u @ %u spp | %u threads\n",
                hdr.triCount, hdr.lmWidth, hdr.lmHeight, hdr.lmSamples, hdr.maxBounces,
                hdr.probeDims[0], hdr.probeDims[1], hdr.probeDims[2], hdr.probeSamples, numThreads);

    gi::BakeStats stats;
    if (!gi::runBake(hdr, tris, outDir, numThreads, doDenoise, previewPPM, stats)) {
        return 1;
    }

    std::printf("[gi_baker] Done in %.2fs (BVH %.2fs | LM %.2fs | Denoise %.2fs | Probes %.2fs)\n",
                stats.totalSeconds, stats.bvhSeconds, stats.lightmapSeconds, stats.denoiseSeconds, stats.probeSeconds);
    std::printf("  Texels: %u/%u (%.1f%%) | Avg Irr: (%.3f, %.3f, %.3f) | Max Irr: (%.2f, %.2f, %.2f) | NaNs: %u\n",
                stats.validTexels, stats.totalTexels,
                100.0 * stats.validTexels / std::max(1u, stats.totalTexels),
                stats.avgIrradiance.x, stats.avgIrradiance.y, stats.avgIrradiance.z,
                stats.maxIrradiance.x, stats.maxIrradiance.y, stats.maxIrradiance.z, stats.nanCount);
    std::printf("  Probes: nudged=%u, filled=%u | Outputs: irr=%.1fKB, dir=%.1fKB, probes=%.1fKB -> %s\n",
                stats.nudgedProbes, stats.filledProbes,
                stats.sizeIrrGz / 1024.0, stats.sizeDirGz / 1024.0, stats.sizeProbesGz / 1024.0,
                outDir.c_str());

    return 0;
}
