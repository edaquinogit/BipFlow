export interface LogoColorAnalysis {
  color: string;
  isChromatic: boolean;
}

interface ColorCluster {
  score: number;
  red: number;
  green: number;
  blue: number;
}

interface HslColor {
  hue: number;
  saturation: number;
  lightness: number;
}

const SAMPLE_SIZE = 64;
const HUE_BUCKET_SIZE = 24;

function rgbToHsl(red: number, green: number, blue: number): HslColor {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (delta > 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r) hue = 60 * (((g - b) / delta) % 6);
    else if (max === g) hue = 60 * ((b - r) / delta + 2);
    else hue = 60 * ((r - g) / delta + 4);
  }

  return {
    hue: hue < 0 ? hue + 360 : hue,
    saturation,
    lightness,
  };
}

function addColor(
  cluster: ColorCluster,
  red: number,
  green: number,
  blue: number,
  weight: number,
): void {
  const totalWeight = cluster.score + weight;
  cluster.red = (cluster.red * cluster.score + red * weight) / totalWeight;
  cluster.green = (cluster.green * cluster.score + green * weight) / totalWeight;
  cluster.blue = (cluster.blue * cluster.score + blue * weight) / totalWeight;
  cluster.score = totalWeight;
}

function createCluster(): ColorCluster {
  return { score: 0, red: 0, green: 0, blue: 0 };
}

function channelToHex(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0');
}

function clusterToHex(cluster: ColorCluster): string {
  return `#${channelToHex(cluster.red)}${channelToHex(cluster.green)}${channelToHex(cluster.blue)}`.toUpperCase();
}

export function extractDominantLogoColor(
  pixels: Uint8ClampedArray,
): LogoColorAnalysis | null {
  const chromaticClusters = new Map<number, ColorCluster>();
  const neutralCluster = createCluster();

  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const alpha = pixels[index + 3]! / 255;
    if (alpha < 0.2) continue;

    const red = pixels[index]!;
    const green = pixels[index + 1]!;
    const blue = pixels[index + 2]!;
    const { hue, saturation, lightness } = rgbToHsl(red, green, blue);

    if (lightness > 0.95) continue;

    if (saturation >= 0.18) {
      const hueBucket = Math.floor(hue / HUE_BUCKET_SIZE);
      const cluster = chromaticClusters.get(hueBucket) ?? createCluster();
      const brightnessWeight = 0.6 + 0.4 * (1 - Math.abs(lightness - 0.55) / 0.55);
      addColor(cluster, red, green, blue, alpha * (0.25 + saturation) * brightnessWeight);
      chromaticClusters.set(hueBucket, cluster);
      continue;
    }

    addColor(neutralCluster, red, green, blue, alpha * 0.35 * (1 - lightness));
  }

  let dominantChromaticCluster: ColorCluster | null = null;
  for (const cluster of chromaticClusters.values()) {
    if (!dominantChromaticCluster || cluster.score > dominantChromaticCluster.score) {
      dominantChromaticCluster = cluster;
    }
  }

  if (dominantChromaticCluster && dominantChromaticCluster.score > neutralCluster.score) {
    return { color: clusterToHex(dominantChromaticCluster), isChromatic: true };
  }

  if (neutralCluster.score > 0) {
    return { color: clusterToHex(neutralCluster), isChromatic: false };
  }

  return null;
}

function loadLogoImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    if (!source.startsWith('blob:') && !source.startsWith('data:')) {
      image.crossOrigin = 'anonymous';
    }

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Nao foi possivel carregar a imagem do logo.'));
    image.src = source;
  });
}

export async function analyzeStorefrontLogo(source: string): Promise<LogoColorAnalysis> {
  if (!source.trim()) {
    throw new Error('Nenhum logo foi informado para analise.');
  }

  const image = await loadLogoImage(source);
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;

  if (imageWidth <= 0 || imageHeight <= 0) {
    throw new Error('A imagem do logo nao possui dimensoes validas.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('O navegador nao permite analisar a imagem do logo.');
  }

  const scale = Math.min(SAMPLE_SIZE / imageWidth, SAMPLE_SIZE / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  context.drawImage(image, (SAMPLE_SIZE - width) / 2, (SAMPLE_SIZE - height) / 2, width, height);

  const analysis = extractDominantLogoColor(
    context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data,
  );
  if (!analysis) {
    throw new Error('Nao foram encontradas cores suficientes no logo.');
  }

  return analysis;
}
