const statusLine = document.querySelector('#status');
window.BP_HEADLESS = true;
try {
  await import('../app.js?v=54');
  window.BP = await window.BP_HEAD;
  if (!BP.ME) {
    statusLine.innerHTML = '<a href="index.html">Choose your player in Brawl Pets</a>, then tap Valley.';
  } else {
    const script = document.createElement('script');
    script.src = 'valley/game.js';
    script.onerror = () => statusLine.textContent = 'Could not load Pet Valley. Reload to retry.';
    document.body.append(script);
  }
} catch (err) {
  console.error(err);
  statusLine.textContent = 'Could not load your profile. Reload to retry.';
}
