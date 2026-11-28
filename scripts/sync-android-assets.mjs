import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const androidAssetsDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'assets');
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Sync built web & 3D motion assets into Android app/src/main/assets
fs.rmSync(androidAssetsDir, { recursive: true, force: true });
copyDirRecursive(publicDir, androidAssetsDir);

// 2. Sync launcher icons into Android mipmap densities
const icon192 = path.join(publicDir, 'icon-192.png');
const icon512 = path.join(publicDir, 'icon-512.png');

const mipmapTargets = [
  { dir: 'mipmap-mdpi', src: icon192 },
  { dir: 'mipmap-hdpi', src: icon192 },
  { dir: 'mipmap-xhdpi', src: icon192 },
  { dir: 'mipmap-xxhdpi', src: icon512 },
  { dir: 'mipmap-xxxhdpi', src: icon512 },
];

for (const target of mipmapTargets) {
  if (!fs.existsSync(target.src)) continue;
  const outDir = path.join(androidResDir, target.dir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.copyFileSync(target.src, path.join(outDir, 'ic_launcher.png'));
}

console.log('Synced web & 3D assets and launcher icons into android/app/src/main.');
