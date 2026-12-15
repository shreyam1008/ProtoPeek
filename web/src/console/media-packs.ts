export type MediaPack = {
  id: 'yt-dlp' | 'gallery-dl' | 'deno' | 'ffmpeg';
  name: string;
  description: string;
  keywords: string;
  platforms: string;
};

export const mediaPacks: MediaPack[] = [
  {
    id: 'yt-dlp',
    platforms:
      'Windows x64, Windows 32-bit, Windows ARM64, Linux x64, Linux ARM64, macOS x64, macOS ARM64',
    name: 'yt-dlp',
    description: 'Save supported video, audio and playlists.',
    keywords: 'video audio youtube playlist extractor',
  },
  {
    id: 'gallery-dl',
    platforms: 'Windows x64, Linux x64',
    name: 'gallery-dl',
    description: 'Save supported image galleries and albums.',
    keywords: 'images gallery photos album extractor',
  },
  {
    id: 'deno',
    platforms: 'Windows x64, Linux x64, Linux ARM64, macOS x64, macOS ARM64',
    name: 'Deno',
    description: 'JavaScript runtime for supported video extractors.',
    keywords: 'javascript runtime youtube yt-dlp video',
  },
  {
    id: 'ffmpeg',
    platforms: 'Windows x64',
    name: 'FFmpeg',
    description: 'Merge video and audio streams for media downloads.',
    keywords: 'video audio merge converter yt-dlp',
  },
];

export const mediaIds = mediaPacks.map(({ id }) => id);
