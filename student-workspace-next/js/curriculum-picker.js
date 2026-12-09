/**
 * Student Progress Tracker — Smart Curriculum Topic Picker
 * Solution 1: Auto-detects student class and row subject to open directly to the book.
 * Allows override via "বই/শ্রেণি পরিবর্তন" link.
 */
(() => {
  const CLASS_DATA = new Map();
  const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[c]));
  const titleOf = node => node?.title || node?.name || node?.number || 'নামহীন পাঠ';
  const digits = value => String(value ?? '').replace(/[০-৯]/g, c => '০১২৩৪৫৬৭৮৯'.indexOf(c));
  
  const classFromUrl = () => {
    const raw = new URLSearchParams(location.search).get('grade') || '';
    const match = raw.match(/[1-5০-৫]/);
    if (!match) return '1';
    const n = Number(digits(match[0]));
    return n >= 1 && n <= 5 ? String(n) : '1';
  };

  const detectSubjectKey = input => {
    const tr = input.closest('tr');
    if (!tr) return null;
    const text = (tr.innerText || '').toLowerCase();
    if (text.includes('বাংলা') || text.includes('bangla')) return 'bangla';
    if (text.includes('ইংরেজি') || text.includes('english') || text.includes('ইংলিশ')) return 'english';
    if (text.includes('গণিত') || text.includes('অংক') || text.includes('math')) return 'math';
    if (text.includes('কুরআন') || text.includes('তাজভীদ') || text.includes('তাজবিদ') || text.includes('quran')) return 'quran-tajweed';
    if (text.includes('আকাইদ') || text.includes('ফিকহ') || text.includes('আকাঈদ') || text.includes('fiqh')) return 'aqidah-fiqh';
    if (text.includes('আরবি') || text.includes('arabic')) return 'arabic';
    if (text.includes('বিজ্ঞান') || text.includes('science')) return 'science';
    if (text.includes('বাংলাদেশ') || text.includes('বিশ্বপরিচয়') || text.includes('বিশ্বপরিচয়') || text.includes('bgs')) return 'bgs';
    return null;
  };

  const getClass = async classNo => {
    if (!CLASS_DATA.has(classNo)) {
      const promise = fetch(`../data/curriculum/ibtedayee/class-${classNo}.json`, { cache: 'no-store' }).then(r => {
        if (!r.ok) throw new Error('Curriculum data unavailable');
        return r.json();
      });
      CLASS_DATA.set(classNo, promise);
    }
    return CLASS_DATA.get(classNo);
  };

  const flatten = (nodes, trail = []) => (nodes || []).flatMap(node => {
    const next = [...trail, node];
    return (node.children?.length ? flatten(node.children, next) : [{ node, trail: next }]);
  });

  const bookOptions = data => data?.books || [];

  const topicOptions = (book) => {
    const roots = book?.nodes || [];
    return roots.flatMap(node => flatten([node]));
  };

  const setNativeValue = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, value); else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
  };

  const close = () => document.querySelector('[data-spt-curriculum-modal]')?.remove();

  const renderTopics = (book, filterText = '') => {
    const list = document.querySelector('[data-spt-curriculum-topics]');
    if (!list) return;
    list.innerHTML = '';
    const term = filterText.trim().toLowerCase();
    
    let all = topicOptions(book);
    if (term) {
      all = all.filter(({ node, trail }) => {
        const title = titleOf(node).toLowerCase();
        const parents = trail.map(titleOf).join(' ').toLowerCase();
        return title.includes(term) || parents.includes(term);
      });
    }

    all.forEach(({ node, trail }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'spt-curriculum-topic';
      const parent = trail.length > 1 ? trail.slice(0, -1).map(titleOf).join(' › ') : '';
      button.innerHTML = `<strong>${escapeHtml(titleOf(node))}</strong><small>${escapeHtml(parent)}${node.page ? ` · পৃষ্ঠা ${escapeHtml(node.page)}` : ''}</small>`;
      button.addEventListener('click', () => {
        const topic = titleOf(node);
        if (window.__sptCurriculumOptions?.onSelect) {
          window.__sptCurriculumOptions.onSelect(topic, []);
        } else if (window.__sptCurriculumInput) {
          setNativeValue(window.__sptCurriculumInput, topic);
        }
        close();
      });
      list.append(button);
    });

    if (!list.children.length) {
      list.innerHTML = `<p class="spt-curriculum-empty">${term ? 'খুঁজে পাওয়া যায়নি। অন্য কিছু লিখুন বা নিজে লিখুন।' : 'এই বইয়ে এখনো কোনো পাঠ নেই।'}</p>`;
    }
  };

  const open = async (inputOrOptions = {}) => {
    close();
    let options = {};
    if (inputOrOptions instanceof HTMLElement) {
      options = { input: inputOrOptions };
    } else {
      options = inputOrOptions;
    }
    window.__sptCurriculumOptions = options;
    window.__sptCurriculumInput = options.input || null;
    
    let detectedClass = classFromUrl();
    if (options.studentClass) {
      const match = String(options.studentClass).match(/[1-5০-৫]/);
      if (match) detectedClass = String(Number(digits(match[0])));
    }
    
    let detectedSubjectKey = options.input ? detectSubjectKey(options.input) : null;
    if (options.subjectName) {
      const t = options.subjectName.toLowerCase();
      if (t.includes('বাংলা') || t.includes('bangla')) detectedSubjectKey = 'bangla';
      else if (t.includes('ইংরেজি') || t.includes('english')) detectedSubjectKey = 'english';
      else if (t.includes('গণিত') || t.includes('math')) detectedSubjectKey = 'math';
      else if (t.includes('কুরআন') || t.includes('quran')) detectedSubjectKey = 'quran-tajweed';
      else if (t.includes('আকাইদ') || t.includes('fiqh')) detectedSubjectKey = 'aqidah-fiqh';
      else if (t.includes('আরবি') || t.includes('arabic')) detectedSubjectKey = 'arabic';
      else if (t.includes('বিজ্ঞান') || t.includes('science')) detectedSubjectKey = 'science';
      else if (t.includes('বাংলাদেশ') || t.includes('বিশ্বপরিচয়')) detectedSubjectKey = 'bgs';
    }

    const modal = document.createElement('div');
    modal.dataset.sptCurriculumModal = '1';
    modal.className = 'spt-curriculum-backdrop';
    modal.innerHTML = `
      <section class="spt-curriculum-modal" role="dialog" aria-modal="true" aria-labelledby="spt-curriculum-title">
        <header>
          <div>
            <p>সিলেবাস সহায়ক (স্মার্ট অটো-সিলেক্ট)</p>
            <h2 id="spt-curriculum-title">আজকের পাঠ / টপিক বেছে নিন</h2>
            <small>টপিক বেছে নেওয়ার পরও আপনি বাক্যটি নিজের মতো করে সম্পাদনা করতে পারবেন।</small>
          </div>
          <button type="button" class="spt-curriculum-close" aria-label="বন্ধ করুন">×</button>
        </header>

        <div id="sptSmartBanner" class="spt-smart-banner">
          <span class="spt-badge-book" id="sptBadgeBook">লোড হচ্ছে…</span>
          <button type="button" class="spt-change-link" id="sptToggleFields">বই বা শ্রেণি পরিবর্তন</button>
        </div>

        <div id="sptFields" class="spt-curriculum-fields" style="display:none;">
          <label>শ্রেণি
            <select data-spt-curriculum-class>
              ${[1,2,3,4,5].map(n => `<option value="${n}" ${String(n) === detectedClass ? 'selected' : ''}>ইবতেদায়ী শ্রেণি ${n}</option>`).join('')}
            </select>
          </label>
          <label>বই
            <select data-spt-curriculum-book disabled>
              <option>লোড হচ্ছে…</option>
            </select>
          </label>
        </div>

        <div class="spt-search-bar">
          <input type="search" class="spt-curriculum-search" id="sptTopicSearch" placeholder="পাঠের নাম দিয়ে খুঁজুন…">
        </div>

        <div data-spt-curriculum-topics class="spt-curriculum-topics">
          <p class="spt-curriculum-empty">লোড হচ্ছে…</p>
        </div>

        <footer>
          <button type="button" class="spt-curriculum-manual">নিজে লিখব</button>
        </footer>
      </section>
    `;
    document.body.append(modal);

    modal.querySelector('.spt-curriculum-close').onclick = close;
    modal.querySelector('.spt-curriculum-manual').onclick = () => { close(); input.focus(); };
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    const classSelect = modal.querySelector('[data-spt-curriculum-class]');
    const bookSelect = modal.querySelector('[data-spt-curriculum-book]');
    const badgeBook = modal.querySelector('#sptBadgeBook');
    const toggleFieldsBtn = modal.querySelector('#sptToggleFields');
    const fieldsDiv = modal.querySelector('#sptFields');
    const searchInput = modal.querySelector('#sptTopicSearch');

    let currentBook = null;

    toggleFieldsBtn.onclick = () => {
      const isHidden = fieldsDiv.style.display === 'none';
      fieldsDiv.style.display = isHidden ? 'grid' : 'none';
      toggleFieldsBtn.textContent = isHidden ? 'লুকান' : 'বই বা শ্রেণি পরিবর্তন';
    };

    const loadClassAndBook = async () => {
      const classNo = classSelect.value || '1';
      badgeBook.textContent = `ইবতেদায়ী শ্রেণি ${classNo} · লোড হচ্ছে…`;
      try {
        const data = await getClass(classNo);
        const books = bookOptions(data);
        
        let targetIndex = 0;
        if (detectedSubjectKey) {
          const matched = books.findIndex(b => b.subjectKey === detectedSubjectKey);
          if (matched >= 0) targetIndex = matched;
        }

        bookSelect.innerHTML = books.map((b, i) => `<option value="${i}" ${i === targetIndex ? 'selected' : ''}>${escapeHtml(b.bookTitle)}</option>`).join('');
        bookSelect.disabled = false;

        currentBook = books[targetIndex];
        badgeBook.textContent = `ইবতেদায়ী শ্রেণি ${classNo} · ${currentBook?.bookTitle || ''}`;
        renderTopics(currentBook, searchInput.value);
      } catch (err) {
        badgeBook.textContent = `তথ্য লোড করা সম্ভব হয়নি`;
        modal.querySelector('[data-spt-curriculum-topics]').innerHTML = `<p class="spt-curriculum-empty">সিলেবাস লোড করতে সমস্যা হয়েছে। দয়া করে নিজে লিখুন।</p>`;
      }
    };

    classSelect.onchange = () => {
      searchInput.value = '';
      loadClassAndBook();
    };

    bookSelect.onchange = async () => {
      const data = await getClass(classSelect.value);
      const books = bookOptions(data);
      currentBook = books[Number(bookSelect.value)];
      badgeBook.textContent = `ইবতেদায়ী শ্রেণি ${classSelect.value} · ${currentBook?.bookTitle || ''}`;
      renderTopics(currentBook, searchInput.value);
    };

    searchInput.oninput = () => {
      if (currentBook) renderTopics(currentBook, searchInput.value);
    };

    await loadClassAndBook();
    searchInput.focus();
  };

  const attach = input => {
    if (input.dataset.sptCurriculumAttached === '1') return;
    input.dataset.sptCurriculumAttached = '1';
    const wrapper = input.parentElement;
    if (!wrapper) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'spt-curriculum-trigger';
    button.textContent = 'সিলেবাস থেকে';
    button.title = 'বই ও পাঠ থেকে সরাসরি আজকের টপিক বেছে নিন';
    button.addEventListener('click', () => open(input));
    wrapper.append(button);
  };

  const scan = () => {
    document.querySelectorAll('input.topic-input[placeholder="আজকের টপিক লিখুন"], input[placeholder="আজকের টপিক লিখুন"]').forEach(attach);
  };

  const start = () => {
    scan();
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  };

  window.openCurriculumPicker = open;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
