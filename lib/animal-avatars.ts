import type { StaticImageData } from 'next/image';
import foxAvatar from '@/src/assets/images/hipster_avatar_fox_1797700763306.jpg';
import catAvatar from '@/src/assets/images/hipster_avatar_cat_1797700764086.jpg';
import pandaAvatar from '@/src/assets/images/hipster_avatar_panda_1797700763632.jpg';
import dogAvatar from '@/src/assets/images/hipster_avatar_dog_1797700765393.jpg';
import deerAvatar from '@/src/assets/images/hipster_avatar_deer_1797700764377.jpg';
import monkeyAvatar from '@/src/assets/images/hipster_avatar_monkey_1797700762707.jpg';

export interface AnimalAvatarOption {
  id: `animal:${'fox' | 'cat' | 'panda' | 'dog' | 'deer' | 'monkey'}`;
  label: string;
  image: StaticImageData;
  imgClassName?: string;
}

export const ANIMAL_AVATARS: AnimalAvatarOption[] = [
  { id: 'animal:dog', label: 'Dog', image: dogAvatar },
  { id: 'animal:fox', label: 'Fox', image: foxAvatar, imgClassName: 'scale-[1.12]' },
  { id: 'animal:deer', label: 'Deer', image: deerAvatar },
  { id: 'animal:cat', label: 'Cat', image: catAvatar },
  { id: 'animal:monkey', label: 'Monkey', image: monkeyAvatar },
  { id: 'animal:panda', label: 'Panda', image: pandaAvatar },
];

export function isAnimalAvatarId(
  value?: string | null
): value is AnimalAvatarOption['id'] {
  return Boolean(value && ANIMAL_AVATARS.some((item) => item.id === value));
}

export function getDefaultAnimalAvatarId(
  seed = 'pocketpilot'
): AnimalAvatarOption['id'] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return ANIMAL_AVATARS[hash % ANIMAL_AVATARS.length].id;
}

export function resolveAvatarSource(
  avatarUrl?: string | null,
  seed?: string
): { kind: 'url'; src: string } | { kind: 'animal'; option: AnimalAvatarOption } {
  if (
    avatarUrl &&
    (avatarUrl.startsWith('data:image/') ||
      avatarUrl.startsWith('https://lh3.googleusercontent.com/'))
  ) {
    return { kind: 'url', src: avatarUrl };
  }

  const matched = ANIMAL_AVATARS.find((item) => item.id === avatarUrl);
  if (matched) {
    return { kind: 'animal', option: matched };
  }

  const fallbackId = getDefaultAnimalAvatarId(seed || 'pocketpilot');
  const fallback =
    ANIMAL_AVATARS.find((item) => item.id === fallbackId) || ANIMAL_AVATARS[0];
  return { kind: 'animal', option: fallback };
}
