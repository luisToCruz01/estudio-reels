// Firma local ("ad hoc"): sin ella, los Mac con chip Apple se niegan a abrir la app.
const { execFileSync } = require('node:child_process'), path = require('node:path');
exports.default = async (c) => {
  if (c.electronPlatformName !== 'darwin') return;
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', path.join(c.appOutDir, `${c.packager.appInfo.productFilename}.app`)], { stdio: 'inherit' });
};
