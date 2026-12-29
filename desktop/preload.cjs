const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('wlsDesktop', {
  isDesktopApp: true,
  platform: process.platform,
});
