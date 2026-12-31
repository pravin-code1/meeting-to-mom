const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

const targetUrl = process.argv[2]; // Optional: e.g. https://abc.ngrok-free.app or https://my-app.onrender.com
const teamsDir = path.join(__dirname, 'teams');
const manifestPath = path.join(teamsDir, 'manifest.json');
const zipOutputPath = path.join(__dirname, 'teams-meeting-mom.zip');

if (!fs.existsSync(manifestPath)) {
  console.error('❌ Error: manifest.json not found in teams/ folder');
  process.exit(1);
}

// Ensure icons exist
const colorPath = path.join(teamsDir, 'color.png');
const outlinePath = path.join(teamsDir, 'outline.png');
if (!fs.existsSync(colorPath) || !fs.existsSync(outlinePath)) {
  console.log('Generating missing Teams icons...');
  require('./create-icons');
}

// If user supplied a public tunnel URL (ngrok or Render), update manifest.json
if (targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    const domain = parsed.hostname;
    const cleanUrl = targetUrl.replace(/\/+$/, '');

    console.log(`Updating manifest with domain: ${domain} (${cleanUrl})...`);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    manifest.developer.websiteUrl = cleanUrl;
    manifest.developer.privacyUrl = `${cleanUrl}/privacy.html`;
    manifest.developer.termsOfUseUrl = `${cleanUrl}/terms.html`;

    if (manifest.configurableTabs && manifest.configurableTabs[0]) {
      manifest.configurableTabs[0].configurationUrl = `${cleanUrl}/config.html`;
    }

    if (manifest.staticTabs && manifest.staticTabs[0]) {
      manifest.staticTabs[0].contentUrl = `${cleanUrl}/index.html`;
      manifest.staticTabs[0].websiteUrl = `${cleanUrl}/index.html`;
    }

    if (!manifest.validDomains.includes(domain)) {
      manifest.validDomains.push(domain);
    }

    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log('✅ Updated manifest.json with target URL');
  } catch (err) {
    console.warn('Could not parse target URL, keeping existing manifest URLs:', err.message);
  }
}

// Remove old zip if exists
if (fs.existsSync(zipOutputPath)) {
  fs.unlinkSync(zipOutputPath);
}

const { ZipArchive } = require('archiver');
const output = fs.createWriteStream(zipOutputPath);
const archive = new ZipArchive({ zlib: { level: 9 } });

output.on('close', () => {
  console.log(`\n🎉 SUCCESS: Teams App Package created (${archive.pointer()} bytes)!`);
  console.log(`👉 File location: ${zipOutputPath}\n`);
  console.log('--- HOW TO TEST LOCALLY IN MICROSOFT TEAMS ---');
  console.log('1. Start your local server: npm start');
  console.log('2. Expose via ngrok: npx ngrok http 3000');
  console.log('3. Repackage with ngrok URL: npm run package https://<your-subdomain>.ngrok-free.app');
  console.log('4. In Teams: Apps -> Manage your apps -> Upload a custom app -> select teams-meeting-mom.zip');
  console.log('5. Open any Teams Meeting -> Click "+ Apps" -> Select Meeting MOM!');
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);

// Append manifest.json, color.png, and outline.png to root of zip
archive.file(manifestPath, { name: 'manifest.json' });
archive.file(colorPath, { name: 'color.png' });
archive.file(outlinePath, { name: 'outline.png' });

archive.finalize();
