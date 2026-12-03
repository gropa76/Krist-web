// Rok v patičce
document.getElementById('rok').textContent = new Date().getFullYear();

// ===== Galerie realizací =====
(function () {
  const lb = document.getElementById('lightbox');
  const img = document.getElementById('lb-img');
  const cap = document.getElementById('lb-caption');
  let photos = [], title = '', i = 0;

  function show() {
    img.src = 'img/' + photos[i] + '.webp';
    img.alt = title + ' – foto ' + (i + 1);
    cap.textContent = title + (photos.length > 1 ? '  ·  ' + (i + 1) + ' / ' + photos.length : '');
    const multi = photos.length > 1;
    lb.querySelector('.lb-prev').hidden = !multi;
    lb.querySelector('.lb-next').hidden = !multi;
  }
  function step(d) { i = (i + d + photos.length) % photos.length; show(); }

  document.querySelectorAll('.ref').forEach(function (el) {
    el.addEventListener('click', function () {
      photos = el.dataset.photos.split('|');
      title = el.dataset.title;
      i = 0;
      show();
      lb.showModal();
    });
  });

  lb.addEventListener('click', function (e) {
    const a = e.target.closest('[data-lb]');
    if (a) {
      if (a.dataset.lb === 'close') lb.close();
      if (a.dataset.lb === 'prev') step(-1);
      if (a.dataset.lb === 'next') step(1);
    } else if (e.target === lb || e.target.classList.contains('lb-inner')) {
      lb.close();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (!lb.open) return;
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  // Swipe na mobilu
  let x0 = null;
  lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (x0 === null || photos.length < 2) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
    x0 = null;
  });
})();

// ===== Poptávkový formulář (bez serveru → otevře e-mail) =====
(function () {
  const form = document.getElementById('poptavka');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    const jmeno = form.jmeno.value.trim();
    const tel = form.telefon.value.trim();
    if (!jmeno || !tel) {
      (jmeno ? form.telefon : form.jmeno).focus();
      return;
    }
    const body = 'Jméno: ' + jmeno + '\nTelefon: ' + tel + '\n\n' + form.zprava.value.trim();
    window.location.href = 'mailto:lkrist@seznam.cz?subject=' +
      encodeURIComponent('Poptávka z webu – ' + jmeno) + '&body=' + encodeURIComponent(body);
    form.hidden = true;
    document.getElementById('dekujeme').hidden = false;
  });
})();
