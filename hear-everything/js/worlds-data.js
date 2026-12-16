// Make Your Own builder presets (everyday human labels; prompts direct Gemini Notebook)

export const BUILDER_TOPICS = [
  { id: 'bio', label: 'My website or bio', text: 'my personal website, bio, or portfolio' },
  { id: 'resume', label: 'My résumé', text: 'my résumé or career story' },
  { id: 'groupchat', label: 'A group chat', text: 'a funny screenshot or thread from my group chat' },
  { id: 'wiki', label: 'Wikipedia rabbit hole', text: 'a late-night Wikipedia article I fell into' },
  { id: 'workpdf', label: 'Exam notes or PDF', text: 'my exam study notes, lecture slides, or a dense work PDF' },
  { id: 'manual', label: 'An everyday manual', text: 'an ordinary appliance manual or instruction guide' },
];

export const BUILDER_STYLES = [
  { id: 'standup', label: 'Stand-up comedy', desc: 'a live brick-wall stand-up comedy club show with sharp timing and pauses for audience laughs' },
  { id: 'anime', label: 'Japanese anime', desc: 'a vivid Japanese anime episode turning every detail of my source into expressive anime storytelling — whether slice-of-life, mystery, sports tournament, or high-stakes showdown, complete with dramatic pauses and iconic anime reactions' },
  { id: 'dj', label: 'Brooklyn vinyl DJ', desc: 'a warm, effortlessly cool personal DJ & music curator session hosted by a smooth Brooklyn / East Coast baritone voice with an upbeat conversational bounce, subtle vinyl warmth, and a head-nodding neo-soul groove — introducing every insight like a friend putting you onto a favorite mixtape' },
  { id: 'telenovela', label: 'Dramatic telenovela', desc: 'a high-drama, gasp-filled soap opera / telenovela treating ordinary facts from my source like unforgettable family plot twists with sweeping strings' },
  { id: 'callin', label: 'Call-in phone show', desc: 'a lively call-in studio show where hosts field realistic band-limited telephone callers, myth-vs-fact challenges, and rapid-fire trivia with caller chimes' },
  { id: 'courtroom', label: 'Courtroom drama', desc: 'a dead-serious live courtroom trial putting the core conflict of my source on formal trial' },
  { id: 'sports', label: '1950s sports call', desc: 'a high-energy 1950s championship play-by-play calling ordinary moments like the final seconds of a title game' },
  { id: 'field', label: 'On-location field tour', desc: 'an immersive present-day field tape where a guide walks listeners through a real physical space — lab, museum gallery, kitchen, street, or rooftop — letting place acoustics carry the scene' },
  { id: 'theater', label: 'Live stage theater', desc: 'a richly voiced live theatrical play or dramatic reading with wooden stage acoustics and expressive timing' },
  { id: 'investigative', label: 'Investigative report', desc: 'an evidence-driven investigative episode piecing together timelines, filings, and source quotes across contrasting channels' },
  { id: 'meditation', label: 'Guided meditation', desc: 'a calm, unhurried solo meditation or quiet late-night reflection with peaceful pauses and gentle warmth' },
  { id: 'coach', label: 'Language coach', desc: 'an interactive bilingual language coaching session set in a real local scene — teaching key phrases slowly syllable-by-syllable with repeat pauses, then switching to natural conversational speed' },
];

export const BUILDER_MUSIC = [
  { id: 'full', label: 'Full orchestral score', rule: 'MUSIC: Build an original, emotionally reactive orchestral score that swells at key turning points and breathes with the speakers.' },
  { id: 'anime_rock', label: 'Anime score & tension', rule: 'MUSIC: Dynamic Japanese anime soundtrack — warm piano and soaring strings for emotional moments, shifting into driving electric guitar and pounding taiko drums when the stakes spike, with sudden silence drops before big reveals.' },
  { id: 'lofi_vinyl', label: 'Smooth vinyl groove', rule: 'MUSIC: Silky, head-nodding instrumental neo-soul and boom-bap groove pulsing warmly underneath — dipping naturally when the host drops a key point and swelling smoothly between tracks.' },
  { id: 'none', label: 'No music (voices only)', rule: 'STRICT AUDIO RULE: No background music of any kind — rely completely on voices, natural pauses, and real environment acoustics.' },
];

export const BUILDER_VIBE = [
  { id: 'studio', label: 'Intimate studio booth', rule: 'ACOUSTIC SPACE & SOUND: Close-mic warm broadcast studio with crisp presence, natural breaths, subtle page turns, and occasional vinyl or cup warmth.' },
  { id: 'field_mic', label: 'On-location field mic', rule: 'ACOUSTIC SPACE & SOUND: Live on-location field microphone capturing real footsteps, doors, street rain, crowd reactions, and shifting physical rooms.' },
  { id: 'phone_line', label: 'Band-limited phone line', rule: 'ACOUSTIC SPACE & SOUND: Contrast crisp studio host mics against realistic band-limited telephone callers with caller chimes and live studio reactions.' },
  { id: 'hall', label: 'Resonant hall / theater', rule: 'ACOUSTIC SPACE & SOUND: Large resonant lecture hall, courtroom, or wooden stage with natural room decay, floor-mic audience Q&A, or live crowd acoustics.' },
];

export const BUILDER_VOICES = [
  { id: 'duo', label: '2 hosts · Natural banter', rule: 'CAST & VOICES (2 speakers): Two distinct, expressive hosts with natural overlaps, breathing, and real chemistry — steered with clear vocal contrast and zero robotic stiffness.' },
  { id: 'ensemble4', label: 'Multi-speaker ensemble', rule: 'CAST & VOICES (Multi-speaker): Cast a lively ensemble of distinct voices with contrasting age, pitch, accent, and energy — natural overlaps, crisp handoffs, and vivid pacing.' },
  { id: 'solo_dj', label: 'Solo host · Smooth DJ', rule: 'CAST & VOICES (Solo): One charismatic, smooth baritone host with a warm Brooklyn / East Coast conversational bounce, natural pauses, genuine chuckles, and zero manufactured stiffness.' },
  { id: 'anime_rivals', label: 'Anime cast · High energy', rule: 'CAST & VOICES (2–3 speakers): Expressive Japanese anime voice acting — a passionate protagonist and a cool, composed senpai trading dramatic pauses, quick banter, and unmistakable anime energy.' },
  { id: 'slow_coach', label: 'Slow & clear · Custom pace', rule: 'CAST & PACING: Deliberate, crystal-clear speaking speed — slow way down on new ideas or foreign phrases with brief pauses, then pick up to lively natural speed.' },
];

export const BUILDER_LANGS = [
  { code: 'EN', value: 'English', name: 'English' },
  { code: 'ES', value: 'Spanish', name: 'Español' },
  { code: 'JA', value: 'Japanese', name: '日本語' },
  { code: 'FR', value: 'French', name: 'Français' },
  { code: 'PT', value: 'Portuguese', name: 'Português' },
  { code: 'KO', value: 'Korean', name: '한국어' },
  { code: 'HI', value: 'Hindi', name: 'हिन्दी' },
];
