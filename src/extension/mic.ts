const msg = document.getElementById('msg') as HTMLElement;
navigator.mediaDevices
  .getUserMedia({ audio: true })
  .then((stream) => {
    stream.getTracks().forEach((t) => t.stop());
    msg.textContent = 'Done. Show Me can hear you now. Go back to your page and hold Control and Option to talk.';
    setTimeout(() => window.close(), 2500);
  })
  .catch(() => {
    msg.textContent = 'The microphone is still blocked. Click the icon at the right of the address bar to allow it, then reload this tab.';
  });
