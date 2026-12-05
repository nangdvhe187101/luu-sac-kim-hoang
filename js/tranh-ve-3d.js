(function () {
  const R2_API_BASE = 'https://kim-hoang-gallery-api.chibtkhs180128.workers.dev';
  const FIREBASE_DB_URL = 'https://luu-sac-kim-hoang-default-rtdb.asia-southeast1.firebasedatabase.app';
  const BULK_ARCHIVE_CUTOFF_MS = Date.parse('2026-12-04T17:55:00Z');

  // 30 tác phẩm tiêu biểu đầu trang (6 hàng × 5 cột desktop): đủ 9 đề tài,
  // không lặp đề tài trong cùng hàng/cột liền kề, mỗi bức một kiểu tô & bảng màu khác biệt.
  const CURATED_TOP_30 = [
    // Hàng 1: Ngựa hồng-lam | Mèo xanh bạc hà | Rồng xanh-tím | Đấu vật mây lam | Tiên đồng hổ xanh lục
    'paintings/1796406410800_ox93ws.webp',
    'paintings/1796406350800_eic4au.webp',
    'paintings/1796406365800_lgxvvt.webp',
    'paintings/1796406290800_n0jhpt.webp',
    'paintings/1796406372800_7ru9jq.webp',
    // Hàng 2: Lợn xanh ngọc | Cá chép vây hồng | Tiên đồng phượng cổ điển | Hái dừa | Mèo hồng-tím
    'paintings/1796406311800_b89m5t.webp',
    'paintings/1796406273800_eykbhd.webp',
    'paintings/1796406373800_xbmzdx.webp',
    'paintings/1796406301800_fietfp.webp',
    'paintings/1796406404800_5nzc6z.webp',
    // Hàng 3: Đấu vật sắc màu | Ngựa trắng | Lợn vàng | Tiên đồng hổ lam-trắng | Tiên đồng phượng cam-ngọc
    'paintings/1796406283800_ih0k7y.webp',
    'paintings/1796406361800_s647k7.webp',
    'paintings/1796406313800_f6kwjj.webp',
    'paintings/1796406371800_yyxlao.webp',
    'paintings/1796406382800_5poghf.webp',
    // Hàng 4: Rồng vàng-hồng | Tiên đồng phượng xanh-vàng | Mèo xanh than-vàng | Cá chép mây cam | Ngựa xanh lam-tím
    'paintings/1796406364800_oldepi.webp',
    'paintings/1796406383800_kbxxua.webp',
    'paintings/1796406401800_oiv25f.webp',
    'paintings/1796406275800_nvf84e.webp',
    'paintings/1796406408800_d0qwx1.webp',
    // Hàng 5: Ngựa nâu hạt dẻ | Lợn hồng sen | Đấu vật mây tím | Tiên đồng hổ nâu vàng | Mèo kem tam thể
    'paintings/1796406414800_auzgp2.webp',
    'paintings/1796406333800_2n6q53.webp',
    'paintings/1796406280800_nrzaej.webp',
    'paintings/1796406370800_fs9edn.webp',
    'paintings/1796406338800_8e2a1s.webp',
    // Hàng 6: Mèo nâu sôcôla | Ngựa xanh đen-vàng | Tiên đồng phượng cobalt | Lợn tím oải hương | Đấu vật vàng-hồng
    'paintings/1796406347800_iise35.webp',
    'paintings/1796406417800_q7zpq7.webp',
    'paintings/1796406390800_ee3rip.webp',
    'paintings/1796406315800_czfiq5.webp',
    'paintings/1796406298800_pvrhpj.webp',
  ];

  // Các bản thử nghiệm tô dở trước đây vẫn hiển thị đủ nhưng xếp xuống cuối cùng.
  const TAIL_ARCHIVE_KEYS = new Set([
    'paintings/1795550572849_aahxfl.png',
    'paintings/1796122508342_cl0zay.webp',
    'paintings/1796103326357_4sm5h5.webp',
    'paintings/1796132373411_8ksjol.webp',
    'paintings/1795783866835_n13bqj.png',
    'paintings/1795959621669_bfr00s.webp',
    'paintings/1795778390769_6yg7at.png',
  ]);

  function getColumnCount() {
    const w = window.innerWidth || 1280;
    if (w >= 1280) return 5;
    if (w >= 1024) return 4;
    if (w >= 640) return 3;
    return 2;
  }

  function getPageStep() {
    return getColumnCount() * 6;
  }

  const isEn =
    document.documentElement.lang === 'en' ||
    window.location.pathname.startsWith('/en');

  const T = isEn
    ? {
        countTotal: (n) => `${n} paintings`,
        loadMore: (rem) => `Load more (${rem} remaining)`,
        newBadge: 'New',
        communityWork: 'Community artwork',
        signedBy: (name) => `Signed: ${name}`,
        emptyAll: 'No 3D paintings yet. Be the first to create one in the 3D Museum!',
        loadError: 'Could not load paintings right now. Please try again.',
        newToast: 'A new 3D painting was just hung!',
        downloading: 'Downloading...',
        download: 'Download image',
      }
    : {
        countTotal: (n) => `${n} bức tranh`,
        loadMore: (rem) => `Xem thêm (còn ${rem} bức)`,
        newBadge: 'Mới',
        communityWork: 'Tác phẩm cộng đồng',
        signedBy: (name) => `Ký tên: ${name}`,
        emptyAll: 'Chưa có bức tranh nào trong kho. Hãy là người đầu tiên sáng tạo trong phòng 3D!',
        loadError: 'Không thể tải danh sách tranh lúc này. Vui lòng thử lại.',
        newToast: 'Vừa có tác phẩm mới được treo!',
        downloading: 'Đang tải...',
        download: 'Tải ảnh',
      };

  const gridEl = document.getElementById('paintings-3d-grid');
  const countEl = document.getElementById('paintings-3d-count');
  const loadMoreWrap = document.getElementById('paintings-3d-more-wrap');
  const loadMoreBtn = document.getElementById('paintings-3d-more-btn');
  const emptyEl = document.getElementById('paintings-3d-empty');

  const modalEl = document.getElementById('p3d-modal');
  const modalImgEl = document.getElementById('p3d-modal-img');
  const modalCounterEl = document.getElementById('p3d-modal-counter');
  const modalCloseBtn = document.getElementById('p3d-modal-close');
  const modalPrevBtn = document.getElementById('p3d-modal-prev');
  const modalNextBtn = document.getElementById('p3d-modal-next');
  const modalDownloadBtn = document.getElementById('p3d-modal-download');

  if (!gridEl) return;

  let allPaintings = [];
  const seenKeys = new Set();
  let visibleLimit = getPageStep();
  let initialFetched = false;
  let activeModalIndex = -1;
  let activeFilteredList = [];
  let toastTimer = null;

  function itemTimestamp(item) {
    if (!item) return 0;
    if (item.uploadedAt) {
      const t = Date.parse(item.uploadedAt);
      if (Number.isFinite(t)) return t;
    }
    if (item.ts && Number.isFinite(Number(item.ts))) return Number(item.ts);
    return 0;
  }

  function diversifyInitialOrder(items) {
    const fresh = [];
    const archive = [];
    for (const it of items) {
      if (itemTimestamp(it) > BULK_ARCHIVE_CUTOFF_MS) fresh.push(it);
      else archive.push(it);
    }

    const curatedSet = new Set(CURATED_TOP_30);
    const curatedMap = new Map();
    const regularRest = [];
    const tailRest = [];

    for (const it of archive) {
      if (curatedSet.has(it.id)) {
        curatedMap.set(it.id, it);
      } else if (TAIL_ARCHIVE_KEYS.has(it.id)) {
        tailRest.push(it);
      } else {
        regularRest.push(it);
      }
    }

    const curated = [];
    for (const id of CURATED_TOP_30) {
      const hit = curatedMap.get(id);
      if (hit) curated.push(hit);
    }

    regularRest.sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));

    const K = 12;
    const sliceOrder = [0, 5, 2, 7, 10, 3, 8, 1, 6, 11, 4, 9];
    const slices = Array.from({ length: K }, () => []);
    for (let i = 0; i < regularRest.length; i++) {
      const sIdx = Math.min(K - 1, Math.floor((i * K) / Math.max(1, regularRest.length)));
      slices[sIdx].push(regularRest[i]);
    }

    const interleavedRest = [];
    const maxLen = Math.max(0, ...slices.map((s) => s.length));
    for (let j = 0; j < maxLen; j++) {
      for (const sIdx of sliceOrder) {
        if (j < slices[sIdx].length) interleavedRest.push(slices[sIdx][j]);
      }
    }

    return [...fresh, ...curated, ...interleavedRest, ...tailRest];
  }

  function showToast(msg) {
    let toast = document.getElementById('p3d-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'p3d-toast';
      toast.className = 'p3d-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3600);
  }

  function getFilteredList() {
    return allPaintings;
  }

  function updateCounters() {
    if (countEl) countEl.textContent = T.countTotal(allPaintings.length);
  }

  function createCard(item, markNew = false) {
    const card = document.createElement('li');
    card.className = 'p3d-card' + (markNew ? ' is-new-arrive' : '');
    card.dataset.paintingKey = item.id || item.url;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'p3d-card__btn';
    btn.setAttribute('aria-label', item.sigName ? T.signedBy(item.sigName) : T.communityWork);

    const media = document.createElement('div');
    media.className = 'p3d-card__media';

    const img = document.createElement('img');
    img.src = item.url;
    img.alt = item.sigName ? `${item.sigName} - Kim Hoàng 3D` : 'Tranh dân gian Kim Hoàng 3D';
    img.loading = markNew ? 'eager' : 'lazy';
    img.decoding = 'async';
    media.appendChild(img);

    if (markNew || item._isNew) {
      const badge = document.createElement('span');
      badge.className = 'p3d-card__badge';
      badge.textContent = T.newBadge;
      media.appendChild(badge);
    }

    btn.appendChild(media);
    btn.addEventListener('click', () => {
      const list = getFilteredList();
      const idx = list.findIndex((p) => (p.id || p.url) === (item.id || item.url));
      openModal(idx >= 0 ? idx : 0);
    });

    card.appendChild(btn);
    return card;
  }

  function renderGrid() {
    activeFilteredList = getFilteredList();
    updateCounters();

    gridEl.innerHTML = '';
    if (activeFilteredList.length === 0) {
      if (emptyEl) {
        emptyEl.hidden = false;
        const msgEl = emptyEl.querySelector('[data-p3d-empty-msg]');
        if (msgEl) msgEl.textContent = T.emptyAll;
      }
      if (loadMoreWrap) loadMoreWrap.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    const slice = activeFilteredList.slice(0, visibleLimit);
    const frag = document.createDocumentFragment();
    for (const item of slice) {
      frag.appendChild(createCard(item, Boolean(item._isNew)));
    }
    gridEl.appendChild(frag);

    const remaining = activeFilteredList.length - slice.length;
    if (loadMoreWrap && loadMoreBtn) {
      if (remaining > 0) {
        loadMoreWrap.hidden = false;
        loadMoreBtn.textContent = T.loadMore(remaining);
      } else {
        loadMoreWrap.hidden = true;
      }
    }
  }

  function renderSkeletons() {
    gridEl.innerHTML = '';
    if (emptyEl) emptyEl.hidden = true;
    if (loadMoreWrap) loadMoreWrap.hidden = true;
    const frag = document.createDocumentFragment();
    const skelCount = getColumnCount() * 2;
    for (let i = 0; i < skelCount; i++) {
      const li = document.createElement('li');
      li.className = 'p3d-card p3d-card--skeleton';
      li.innerHTML = '<div class="p3d-card__media"></div>';
      frag.appendChild(li);
    }
    gridEl.appendChild(frag);
  }

  function prependNewPainting(rawItem, fromLiveEvent = true) {
    if (!rawItem || !rawItem.url) return false;
    const key = rawItem.id || rawItem.url;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);

    const item = {
      id: rawItem.id || key,
      url: rawItem.url,
      sigName: String(rawItem.sigName || '').trim(),
      uploadedAt:
        rawItem.uploadedAt ||
        (rawItem.ts ? new Date(Number(rawItem.ts)).toISOString() : new Date().toISOString()),
      ts: rawItem.ts || Date.now(),
      _isNew: fromLiveEvent,
    };

    allPaintings.unshift(item);
    updateCounters();

    if (!initialFetched) return true;

    if (fromLiveEvent) {
      showToast(T.newToast);
    }

    if (emptyEl) emptyEl.hidden = true;
    const card = createCard(item, true);
    gridEl.prepend(card);
    visibleLimit += 1;
    activeFilteredList = getFilteredList();
    if (activeModalIndex >= 0) activeModalIndex += 1;
    return true;
  }

  function updateModalContent() {
    if (activeModalIndex < 0 || activeModalIndex >= activeFilteredList.length) return;
    const item = activeFilteredList[activeModalIndex];
    if (modalImgEl) {
      modalImgEl.src = item.url;
      modalImgEl.alt = item.sigName || T.communityWork;
    }
    if (modalCounterEl) {
      modalCounterEl.textContent = `${activeModalIndex + 1} / ${activeFilteredList.length}`;
    }
    const single = activeFilteredList.length <= 1;
    if (modalPrevBtn) modalPrevBtn.disabled = single;
    if (modalNextBtn) modalNextBtn.disabled = single;
  }

  let lastTriggerEl = null;
  function openModal(index) {
    if (!modalEl) return;
    lastTriggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    activeFilteredList = getFilteredList();
    if (!activeFilteredList.length) return;
    activeModalIndex = Math.max(0, Math.min(index, activeFilteredList.length - 1));
    updateModalContent();
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    if (!modalEl) return;
    if (document.activeElement && modalEl.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    activeModalIndex = -1;
    document.body.style.overflow = '';
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      try { lastTriggerEl.focus({ preventScroll: true }); } catch (_) {}
    }
    lastTriggerEl = null;
  }

  function stepModal(delta) {
    if (!activeFilteredList.length) return;
    activeModalIndex = (activeModalIndex + delta + activeFilteredList.length) % activeFilteredList.length;
    updateModalContent();
  }

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl || (e.target && e.target.classList && e.target.classList.contains('tranh-lightbox-inner'))) {
        closeModal();
      }
    });
  }
  if (modalPrevBtn) modalPrevBtn.addEventListener('click', () => stepModal(-1));
  if (modalNextBtn) modalNextBtn.addEventListener('click', () => stepModal(1));
  async function blobToPngBlob(blob) {
    let source = null;
    let width = 0;
    let height = 0;
    let fallbackUrl = null;
    try {
      if (typeof createImageBitmap === 'function') {
        source = await createImageBitmap(blob);
        width = source.width;
        height = source.height;
      } else {
        fallbackUrl = URL.createObjectURL(blob);
        source = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = fallbackUrl;
        });
        width = source.naturalWidth || source.width;
        height = source.naturalHeight || source.height;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(source, 0, 0, width, height);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) throw new Error('PNG encode failed');
      return pngBlob;
    } finally {
      if (source && typeof source.close === 'function') {
        try { source.close(); } catch (_) {}
      }
      if (fallbackUrl) URL.revokeObjectURL(fallbackUrl);
    }
  }

  if (modalDownloadBtn) {
    modalDownloadBtn.addEventListener('click', async () => {
      const item = activeFilteredList[activeModalIndex];
      if (!item || !item.url) return;
      modalDownloadBtn.disabled = true;
      modalDownloadBtn.classList.add('is-busy');
      try {
        const res = await fetch(item.url, { mode: 'cors' });
        if (!res.ok) throw new Error('fetch failed');
        const blob = await res.blob();
        const pngBlob = await blobToPngBlob(blob);
        const blobUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `tranh-kim-hoang-${activeModalIndex + 1}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      } catch (_) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
      } finally {
        modalDownloadBtn.disabled = false;
        modalDownloadBtn.classList.remove('is-busy');
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!modalEl || !modalEl.classList.contains('is-open')) return;
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'ArrowLeft') stepModal(-1);
    else if (e.key === 'ArrowRight') stepModal(1);
  });

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      visibleLimit += getPageStep();
      renderGrid();
    });
  }

  async function fetchPaintingsJson() {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    const endpoints = isLocal
      ? ['/api/paintings', `${R2_API_BASE}/api/paintings`]
      : [`${R2_API_BASE}/api/paintings`, '/api/paintings'];
    let lastErr = null;
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && Array.isArray(data.items)) return data;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Failed to load paintings');
  }

  async function loadInitialPaintings() {
    renderSkeletons();
    try {
      const data = await fetchPaintingsJson();
      const items = Array.isArray(data && data.items) ? data.items : [];
      const loaded = [];
      for (const it of items) {
        if (!it || !it.url) continue;
        const key = it.id || it.url;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        loaded.push({
          id: it.id || key,
          url: it.url,
          sigName: String(it.sigName || '').trim(),
          uploadedAt: it.uploadedAt || '',
          _isNew: false,
        });
      }
      allPaintings = diversifyInitialOrder(loaded);
      initialFetched = true;
      renderGrid();
    } catch (_) {
      initialFetched = true;
      gridEl.innerHTML = '';
      if (emptyEl) {
        emptyEl.hidden = false;
        const msgEl = emptyEl.querySelector('[data-p3d-empty-msg]');
        if (msgEl) msgEl.textContent = T.loadError;
      }
    }
  }

  let paintingChannel = null;
  let paintingEs = null;
  let reconnectTimer = null;
  let retryCount = 0;
  let initialRtSnapshotDone = false;

  function startRealtimeFeed() {
    if (typeof BroadcastChannel !== 'undefined' && !paintingChannel) {
      try {
        paintingChannel = new BroadcastChannel('lskh_paintings_rt');
        paintingChannel.onmessage = (ev) => {
          const msg = ev && ev.data;
          if (msg && msg.type === 'new-painting' && msg.item) {
            prependNewPainting(msg.item, true);
          }
        };
      } catch (_) {}
    }

    if (typeof EventSource === 'undefined') return;

    const connect = () => {
      if (paintingEs) {
        try { paintingEs.close(); } catch (_) {}
        paintingEs = null;
      }
      const sseUrl = `${FIREBASE_DB_URL}/painting_events.json?orderBy=%22ts%22&limitToLast=20`;
      let es;
      try {
        es = new EventSource(sseUrl);
      } catch (_) {
        return;
      }
      paintingEs = es;

      es.onopen = () => {
        retryCount = 0;
      };

      const onEvent = (e) => {
        retryCount = 0;
        let payload;
        try { payload = JSON.parse(e.data); } catch (_) { return; }
        if (!payload || !('data' in payload)) return;

        if (payload.path === '/') {
          const obj = payload.data;
          const items = obj && typeof obj === 'object'
            ? Object.values(obj)
                .filter((p) => p && typeof p === 'object' && p.url)
                .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0))
            : [];
          if (!initialRtSnapshotDone) {
            initialRtSnapshotDone = true;
            for (const item of items) {
              if (itemTimestamp(item) > BULK_ARCHIVE_CUTOFF_MS) {
                prependNewPainting(item, false);
              }
            }
          } else {
            for (const item of items) prependNewPainting(item, true);
          }
          return;
        }

        const item = payload.data;
        if (item && typeof item === 'object' && item.url) {
          prependNewPainting(item, initialRtSnapshotDone);
        }
      };

      es.addEventListener('put', onEvent);
      es.addEventListener('patch', onEvent);
      es.onerror = () => {
        try { es.close(); } catch (_) {}
        if (paintingEs === es) paintingEs = null;
        if (retryCount >= 5) return;
        const delays = [4000, 10000, 20000, 30000, 30000];
        const delay = delays[Math.min(retryCount, delays.length - 1)];
        retryCount += 1;
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    const cleanup = () => {
      clearTimeout(reconnectTimer);
      if (paintingEs) {
        try { paintingEs.close(); } catch (_) {}
        paintingEs = null;
      }
      if (paintingChannel) {
        try { paintingChannel.close(); } catch (_) {}
        paintingChannel = null;
      }
    };
    window.addEventListener('pagehide', cleanup);
    window.addEventListener('beforeunload', cleanup);
  }

  loadInitialPaintings().then(startRealtimeFeed);
})();
