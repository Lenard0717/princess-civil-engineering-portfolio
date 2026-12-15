(() => {
  const viewer = document.createElement('dialog');
  if (!viewer.showModal) return;

  viewer.className = 'photo-viewer';
  viewer.setAttribute('aria-label', 'Photo viewer');
  viewer.innerHTML = `
    <div class="viewer-stage">
      <img draggable="false" alt="">
    </div>
    <div class="viewer-controls">
      <button type="button" class="viewer-out" aria-label="Zoom out" title="Zoom out (−)">−</button>
      <output aria-label="Zoom level">100%</output>
      <button type="button" class="viewer-in" aria-label="Zoom in" title="Zoom in (+)">+</button>
      <button type="button" class="viewer-fit" title="Fit to screen (0)">Fit</button>
      <button type="button" class="viewer-close" aria-label="Close photo" title="Close (Esc)" autofocus>×</button>
    </div>`;

  const stage = viewer.querySelector('.viewer-stage');
  const photo = viewer.querySelector('img');
  const zoomIn = viewer.querySelector('.viewer-in');
  const zoomOut = viewer.querySelector('.viewer-out');
  const level = viewer.querySelector('output');
  const minZoom = 0.5;
  const maxZoom = 5;
  const step = 0.25;
  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;

  function positionPhoto() {
    // Keep the photo centered on any axis where it still fits.
    const limitX = Math.max(0, (photo.offsetWidth * zoom - stage.clientWidth) / 2);
    const limitY = Math.max(0, (photo.offsetHeight * zoom - stage.clientHeight) / 2);
    offsetX = Math.min(limitX, Math.max(-limitX, offsetX));
    offsetY = Math.min(limitY, Math.max(-limitY, offsetY));
    photo.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`;
  }

  function setZoom(value, anchor) {
    const next = Math.min(maxZoom, Math.max(minZoom, value));
    // Keep the point under the cursor or finger in place as the scale changes.
    const bounds = stage.getBoundingClientRect();
    const x = anchor ? anchor.clientX - bounds.left - bounds.width / 2 : 0;
    const y = anchor ? anchor.clientY - bounds.top - bounds.height / 2 : 0;
    offsetX = x + (offsetX - x) * next / zoom;
    offsetY = y + (offsetY - y) * next / zoom;
    zoom = next;
    positionPhoto();
    stage.classList.toggle('is-zoomed', zoom > 1);
    level.value = Math.round(zoom * 100) + '%';
    zoomOut.disabled = zoom <= minZoom;
    zoomIn.disabled = zoom >= maxZoom;
  }

  for (const thumbnail of document.querySelectorAll('main a[href] > img')) {
    const link = thumbnail.parentElement;
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      photo.src = link.href;
      photo.alt = thumbnail.alt;
      document.body.append(viewer);
      viewer.showModal();
      setZoom(1);
    });
  }

  zoomIn.addEventListener('click', () => setZoom(zoom + step));
  zoomOut.addEventListener('click', () => setZoom(zoom - step));
  viewer.querySelector('.viewer-fit').addEventListener('click', () => setZoom(1));
  viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case '+':
      case '=': return setZoom(zoom + step);
      case '-': return setZoom(zoom - step);
      case '0': return setZoom(1);
      case 'ArrowLeft': offsetX += 50; break;
      case 'ArrowRight': offsetX -= 50; break;
      case 'ArrowUp': offsetY += 50; break;
      case 'ArrowDown': offsetY -= 50; break;
      default: return;
    }
    event.preventDefault();
    positionPhoto();
  });

  stage.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * 100;
    setZoom(zoom * Math.exp(-delta * 0.002), event);
  }, { passive: false });

  const pointers = new Map();
  let dragged = false;
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    event.target.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    dragged = pointers.size > 1;
  });
  stage.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;

    const dx = event.clientX - previous.clientX;
    const dy = event.clientY - previous.clientY;
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    dragged = true;
    pointers.set(event.pointerId, event);
    if (pointers.size === 2) {
      // Each finger moves relative to the other during a pinch.
      const [first, second] = pointers.values();
      const other = first === event ? second : first;
      const distance = point => Math.hypot(point.clientX - other.clientX, point.clientY - other.clientY);
      const previousDistance = distance(previous);
      if (previousDistance) setZoom(zoom * distance(event) / previousDistance, other);
    } else {
      offsetX += dx;
      offsetY += dy;
      positionPhoto();
    }
  });
  stage.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));
  stage.addEventListener('click', event => {
    if (dragged) return;
    if (event.target === photo) setZoom(zoom > 1 ? 1 : 2, event);
    else viewer.close();
  });

  new ResizeObserver(positionPhoto).observe(stage);
  viewer.addEventListener('close', () => {
    // A new photo can open before the previous close event is delivered.
    if (viewer.open) return;
    pointers.clear();
    viewer.remove();
  });
})();
