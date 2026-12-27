export type Expression = 'smirk' | 'shock' | 'determined' | 'blink';
export type CharacterId = 'vexa' | 'kael' | 'bell_ringer' | 'npc';
export type LocationId = 'sky_bridge' | 'bell_tower_square';
export type CameraMove = 'aerial_dive' | 'push_in' | 'impact_shake' | 'whip_pan' | 'orbit';
export type CameraAngle = 'three_quarter' | 'low_angle' | 'high_aerial' | 'over_shoulder' | 'dutch_tilt';
export type CameraFocus =
  | 'vexa'
  | 'vexa_closeup'
  | 'warden'
  | 'warden_closeup'
  | 'tower'
  | 'plaza'
  | 'bridge'
  | 'kael';
export type VfxId =
  | 'cyan_shockwave'
  | 'glass_shards'
  | 'radial_speed_lines'
  | 'impact_flash'
  | 'bell_ripple'
  | 'seal_glow'
  | 'none';
export type SfxId =
  | 'whoosh_fast'
  | 'impact_heavy'
  | 'bell_chime'
  | 'riser_tension'
  | 'bass_drop'
  | 'pop_ui';

export interface EpisodeFormat {
  width: 1080;
  height: 1920;
  fps: 30;
  codec: 'libx264';
  pixel_format: 'yuv420p';
  audio_codec: 'aac';
  audio_bitrate: '192k';
  target_lufs: -14;
  true_peak_db: -1.5;
}

export interface CastMember {
  character: CharacterId;
  expression: Expression;
  role?: 'baker' | 'blacksmith' | 'elder';
  position?: [number, number, number];
}

export interface SoundCue {
  name: SfxId;
  offset_frames: number;
  gain_db: number;
}

export interface Shot {
  id: number;
  duration_frames: number;
  location: LocationId;
  camera: CameraMove;
  camera_angle: CameraAngle;
  camera_focus: CameraFocus;
  cast: CastMember[];
  action: string;
  vo: string;
  pause_after_ms: number;
  keywords: string[];
  bgm: string;
  sfx: SoundCue[];
  vfx: VfxId[];
}

export interface MusicTrack {
  file: string;
  start_shot: number;
  end_shot: number;
  gain_db: number;
}

export interface Episode {
  episode_version: 2;
  episode_id: string;
  series: string;
  title: string;
  format: EpisodeFormat;
  music: Record<string, MusicTrack>;
  shots: Shot[];
  social_captions: [string, string, string];
}

export interface WordEvent {
  word: string;
  start: number;
  end: number;
}

const characters = new Set<CharacterId>(['vexa', 'kael', 'bell_ringer', 'npc']);
const expressions = new Set<Expression>(['smirk', 'shock', 'determined', 'blink']);
const cameraMoves = new Set<CameraMove>(['aerial_dive', 'push_in', 'impact_shake', 'whip_pan', 'orbit']);
const cameraAngles = new Set<CameraAngle>(['three_quarter', 'low_angle', 'high_aerial', 'over_shoulder', 'dutch_tilt']);
const cameraFoci = new Set<CameraFocus>([
  'vexa',
  'vexa_closeup',
  'warden',
  'warden_closeup',
  'tower',
  'plaza',
  'bridge',
  'kael',
]);
const locations = new Set<LocationId>(['sky_bridge', 'bell_tower_square']);
const vfxIds = new Set<VfxId>([
  'cyan_shockwave',
  'glass_shards',
  'radial_speed_lines',
  'impact_flash',
  'bell_ripple',
  'seal_glow',
  'none',
]);
const sfxIds = new Set<SfxId>([
  'whoosh_fast',
  'impact_heavy',
  'bell_chime',
  'riser_tension',
  'bass_drop',
  'pop_ui',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const requireString: (value: unknown, label: string) => asserts value is string = (value, label) => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} must be a non-empty string`);
  }
};

const requireEnum: <T extends string>(
  value: unknown,
  options: Set<T>,
  label: string,
) => asserts value is T = <T extends string>(
  value: unknown,
  options: Set<T>,
  label: string,
) => {
  if (typeof value !== 'string' || !options.has(value as T)) {
    throw new Error(`${label} has unsupported value ${JSON.stringify(value)}`);
  }
};

export const assertEpisode: (value: unknown) => asserts value is Episode = (value) => {
  if (!isRecord(value)) throw new Error('Episode must be a JSON object');
  if (value.episode_version !== 2) throw new Error('episode_version must be 2');
  if (typeof value.episode_id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(value.episode_id)) {
    throw new Error('episode_id must contain only lowercase letters, numbers, underscores, or hyphens');
  }
  requireString(value.series, 'series');
  requireString(value.title, 'title');
  const format = value.format;
  if (!isRecord(format)) throw new Error('format must be an object');
  const expectedFormat = {
    width: 1080,
    height: 1920,
    fps: 30,
    codec: 'libx264',
    pixel_format: 'yuv420p',
    audio_codec: 'aac',
    audio_bitrate: '192k',
    target_lufs: -14,
    true_peak_db: -1.5,
  };
  for (const [key, expected] of Object.entries(expectedFormat)) {
    if (format[key] !== expected) throw new Error(`format.${key} must be ${expected}`);
  }
  if (!isRecord(value.music) || Object.keys(value.music).length === 0) {
    throw new Error('music must define at least one BGM track');
  }
  for (const [id, track] of Object.entries(value.music)) {
    if (!/^[a-z0-9_]+$/.test(id) || !isRecord(track)) throw new Error(`Invalid music entry: ${id}`);
    if (typeof track.file !== 'string' || !/^[a-z0-9_-]+\.ogg$/.test(track.file)) {
      throw new Error(`music.${id}.file must be an OGG filename`);
    }
    const startShot = track.start_shot;
    const endShot = track.end_shot;
    if (
      typeof startShot !== 'number' || typeof endShot !== 'number' ||
      !Number.isInteger(startShot) || !Number.isInteger(endShot) ||
      startShot < 1 || endShot < startShot
    ) {
      throw new Error(`music.${id} has invalid shot range`);
    }
    if (typeof track.gain_db !== 'number' || track.gain_db < -60 || track.gain_db > 6) {
      throw new Error(`music.${id}.gain_db must be between -60 and 6`);
    }
  }
  if (!Array.isArray(value.shots) || value.shots.length < 12) {
    throw new Error('shots must contain at least 12 cuts');
  }
  for (const [trackId, candidate] of Object.entries(value.music)) {
    if (!isRecord(candidate)) throw new Error(`music.${trackId} must be an object`);
    const startShot = candidate.start_shot;
    const endShot = candidate.end_shot;
    if (typeof startShot !== 'number' || typeof endShot !== 'number' || startShot > value.shots.length || endShot > value.shots.length) {
      throw new Error(`music.${trackId} references a shot outside the episode`);
    }
  }
  const seenIds = new Set<number>();
  for (const [index, candidate] of value.shots.entries()) {
    if (!isRecord(candidate)) throw new Error(`shots[${index}] must be an object`);
    const shot = candidate;
    const shotId = shot.id;
    if (typeof shotId !== 'number' || !Number.isInteger(shotId) || shotId !== index + 1 || seenIds.has(shotId)) {
      throw new Error(`shots[${index}].id must be the unique sequential id ${index + 1}`);
    }
    seenIds.add(shotId);
    const durationFrames = shot.duration_frames;
    if (
      typeof durationFrames !== 'number' || !Number.isInteger(durationFrames) ||
      durationFrames < 24 || durationFrames > 180
    ) {
      throw new Error(`shots[${index}].duration_frames must be between 24 and 180`);
    }
    requireEnum(shot.location, locations, `shots[${index}].location`);
    requireEnum(shot.camera, cameraMoves, `shots[${index}].camera`);
    requireEnum(shot.camera_angle, cameraAngles, `shots[${index}].camera_angle`);
    requireEnum(shot.camera_focus, cameraFoci, `shots[${index}].camera_focus`);
    const action = shot.action;
    const voiceover = shot.vo;
    const bgm = shot.bgm;
    requireString(action, `shots[${index}].action`);
    requireString(voiceover, `shots[${index}].vo`);
    if (
      typeof shot.pause_after_ms !== 'number' || !Number.isInteger(shot.pause_after_ms) ||
      shot.pause_after_ms < 0 || shot.pause_after_ms > 3000
    ) {
      throw new Error(`shots[${index}].pause_after_ms must be an integer between 0 and 3000`);
    }
    if (!Array.isArray(shot.cast) || shot.cast.length === 0) throw new Error(`shots[${index}].cast must not be empty`);
    for (const [castIndex, member] of shot.cast.entries()) {
      if (!isRecord(member)) throw new Error(`shots[${index}].cast[${castIndex}] must be an object`);
      requireEnum(member.character, characters, `shots[${index}].cast[${castIndex}].character`);
      requireEnum(member.expression, expressions, `shots[${index}].cast[${castIndex}].expression`);
      if (member.character === 'npc' && !['baker', 'blacksmith', 'elder'].includes(String(member.role))) {
        throw new Error(`shots[${index}].cast[${castIndex}].role must be baker, blacksmith, or elder`);
      }
      if (member.position !== undefined) {
        if (
          !Array.isArray(member.position) ||
          member.position.length !== 3 ||
          member.position.some((coordinate) => typeof coordinate !== 'number' || !Number.isFinite(coordinate))
        ) {
          throw new Error(`shots[${index}].cast[${castIndex}].position must be three finite coordinates`);
        }
      }
    }
    const positionedCast = shot.cast.filter(
      (member): member is Record<string, unknown> & {position: [number, number, number]} =>
        isRecord(member) && Array.isArray(member.position) && member.position.length === 3,
    );
    for (let first = 0; first < positionedCast.length; first++) {
      for (let second = first + 1; second < positionedCast.length; second++) {
        const a = positionedCast[first].position;
        const b = positionedCast[second].position;
        const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (distance < 1.2) {
          throw new Error(`shots[${index}] positioned cast members must be at least 1.2 units apart`);
        }
      }
    }
    if (!Array.isArray(shot.keywords) || shot.keywords.length === 0) throw new Error(`shots[${index}].keywords must not be empty`);
    for (const [keywordIndex, keyword] of shot.keywords.entries()) {
      requireString(keyword, `shots[${index}].keywords[${keywordIndex}]`);
      if (!voiceover.toLocaleLowerCase().includes(keyword.toLocaleLowerCase())) {
        throw new Error(`shots[${index}] VO does not include keyword "${keyword}"`);
      }
    }
    requireString(bgm, `shots[${index}].bgm`);
    if (!(bgm in value.music)) throw new Error(`shots[${index}] references undefined BGM "${bgm}"`);
    const music = value.music[bgm];
    if (!isRecord(music)) throw new Error(`shots[${index}] references invalid BGM "${bgm}"`);
    const musicStart = music.start_shot;
    const musicEnd = music.end_shot;
    if (
      typeof musicStart !== 'number' || typeof musicEnd !== 'number' ||
      shotId < musicStart || shotId > musicEnd
    ) {
      throw new Error(`shots[${index}] references BGM "${bgm}" outside its declared shot range`);
    }
    if (!Array.isArray(shot.sfx)) throw new Error(`shots[${index}].sfx must be an array`);
    for (const [sfxIndex, cue] of shot.sfx.entries()) {
      if (!isRecord(cue)) throw new Error(`shots[${index}].sfx[${sfxIndex}] must be an object`);
      requireEnum(cue.name, sfxIds, `shots[${index}].sfx[${sfxIndex}].name`);
      const offsetFrames = cue.offset_frames;
      if (typeof offsetFrames !== 'number' || !Number.isInteger(offsetFrames) || offsetFrames < 0 || offsetFrames >= durationFrames) {
        throw new Error(`shots[${index}].sfx[${sfxIndex}].offset_frames is outside its shot`);
      }
      if (typeof cue.gain_db !== 'number' || cue.gain_db < -60 || cue.gain_db > 6) {
        throw new Error(`shots[${index}].sfx[${sfxIndex}].gain_db must be between -60 and 6`);
      }
    }
    if (!Array.isArray(shot.vfx)) throw new Error(`shots[${index}].vfx must be an array`);
    for (const [vfxIndex, vfx] of shot.vfx.entries()) {
      requireEnum(vfx, vfxIds, `shots[${index}].vfx[${vfxIndex}]`);
    }
  }
  if (!Array.isArray(value.social_captions) || value.social_captions.length !== 3 || value.social_captions.some((caption) => typeof caption !== 'string' || !caption.trim())) {
    throw new Error('social_captions must contain exactly three non-empty captions');
  }
};

export const episodeDurationInFrames = (episode: Episode): number =>
  episode.shots.reduce((total, shot) => total + shot.duration_frames, 0);
