const sharp = require('sharp');
const pngToIcoModule = require('png-to-ico');
const fs = require('node:fs');
const path = require('node:path');

const pngToIco = pngToIcoModule.default || pngToIcoModule;

async function createIcon() {
  const svgPath = path.join(__dirname, '../client/public/favicon.svg');
  const outputPath = path.join(__dirname, 'icon.ico');

  const svg = fs.readFileSync(svgPath);
  const sizes = [16, 24, 32, 48, 64, 128, 256];

  const pngImages = await Promise.all(
    sizes.map(size =>
      sharp(svg)
        .resize(size, size)
        .png()
        .toBuffer()
    )
  );

  const ico = await pngToIco(pngImages);
  fs.writeFileSync(outputPath, ico);

  console.log('DevOrbia icon created:', outputPath);
}

createIcon().catch(error => {
  console.error('Icon generation failed:', error);
  process.exit(1);
});
