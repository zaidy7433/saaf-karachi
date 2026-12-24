const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
const save = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
};
const data = form => Object.fromEntries(new FormData(form));
const whatsappNumber = String(TEAM_WHATSAPP || '').replace(/\D/g, '');
const wa = text => `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`;
const emailReport = text => `mailto:${TEAM_EMAIL}?subject=${encodeURIComponent('Saaf Karachi report')}&body=${encodeURIComponent(text)}`;
const el = (tag, text, className) => {
  const element = document.createElement(tag);
  element.textContent = text;
  if (className) element.className = className;
  return element;
};

function sendBox(box, text, saved = true, notificationChannel = '') {
  if (whatsappNumber) {
    const whatsapp = el('a', '💬 Send by WhatsApp', 'btn');
    whatsapp.href = wa(text);
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener';
    box.append(whatsapp);
  }
  if (TEAM_EMAIL) {
    const email = el('a', '✉️ Send by email', 'btn alt');
    email.href = emailReport(text);
    box.append(email);
  }
  if (!whatsappNumber && !TEAM_EMAIL) {
    box.append(el('p', saved
      ? '⚠️ Saved to your account, but no team contact is configured.'
      : '⚠️ Not saved or sent. Please keep a copy of these details.'));
    return;
  }
  box.prepend(el('p', saved
    ? notificationChannel
      ? `Saved to your account. An automatic email alert was accepted. Use a share link below to send another copy.`
      : 'Saved to your account, but no automatic email alert was confirmed. Choose a share link below and press send if you want to notify the team.'
    : 'This report was not saved. You can still send it to the team using an option below.'));
}

if ($('nav') && !$('nav a[href="account.html"]')) {
  const accountLink = el('a', 'User Login');
  accountLink.href = 'account.html';
  $('nav').append(accountLink);
}

if ($('#menu')) {
  $('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('nav').classList.toggle('open'));
}

const welcomeKey = 'saafKarachiWelcomeSeenV2';
let welcomeSeen = false;
try {
  welcomeSeen = sessionStorage.getItem(welcomeKey) === 'true';
} catch (error) {
  console.warn('Could not read the welcome dialog session state.', error);
}

if (!welcomeSeen) {
  const dialog = document.createElement('dialog');
  dialog.className = 'welcome-dialog';
  dialog.setAttribute('aria-labelledby', 'welcomeTitle');
  dialog.setAttribute('aria-describedby', 'welcomeMessage');
  const card = el('div', '', 'welcome-card');
  const closeWelcome = () => {
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
  };
  const closeButton = el('button', '×', 'welcome-close');
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close welcome message');
  closeButton.autofocus = true;
  closeButton.onclick = closeWelcome;

  const heading = el('h2', 'Welcome to Saaf Karachi');
  heading.id = 'welcomeTitle';
  const message = el('p', 'Keep Karachi cleaner, one report and one cleanup at a time.');
  message.id = 'welcomeMessage';
  const reportLink = el('a', '📍 Report a problem', 'btn');
  reportLink.href = 'complain.html';
  const exploreButton = el('button', 'Explore the site', 'btn alt');
  exploreButton.type = 'button';
  exploreButton.onclick = closeWelcome;
  const actions = el('div', '', 'welcome-actions');
  actions.append(reportLink, exploreButton);

  card.append(
    closeButton,
    el('span', '🌱', 'welcome-plant'),
    heading,
    message,
    actions,
    el('p', 'Your neighborhood can make a difference.', 'welcome-fineprint')
  );
  dialog.append(card);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeWelcome();
  });
  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');

  try {
    sessionStorage.setItem(welcomeKey, 'true');
  } catch (error) {
    console.warn('Could not save the welcome dialog session state.', error);
  }
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.remove('hide');
      observer.unobserve(entry.target);
    }
  }));
  const animatedSections = new Set([
    ...$$('.reveal'),
    ...$$('main > .panel, main > .band, main > h2, main > .grid > .card')
  ]);
  animatedSections.forEach(element => {
    element.classList.add('reveal', 'hide');
    observer.observe(element);
  });
}

if ($('#pledge')) {
  const showPledge = () => { $('#pledgeMsg').textContent = '🎉 Shukriya! You are a Saaf Karachi hero.'; };
  if (load('pledged', false)) showPledge();
  $('#pledge').onclick = () => {
    $('#pledgeMsg').textContent = save('pledged', true)
      ? '🎉 Shukriya! You are a Saaf Karachi hero.'
      : 'Your pledge could not be saved on this device. Please try again.';
  };
}

if ($('#prog')) {
  const steps = Array.from($$('.step'));
  const savedSteps = load('cleanupSteps', []);
  steps.forEach((step, index) => { step.checked = Array.isArray(savedSteps) && savedSteps.includes(index); });
  const updateProgress = () => {
    const completed = steps.reduce((count, step) => count + Number(step.checked), 0);
    $('#prog').value = completed;
    $('#progMsg').textContent = completed === steps.length
      ? 'All steps complete. Thank you for keeping the cleanup safe!'
      : `${completed} of ${steps.length} steps complete. Your progress is saved on this device.`;
    if (!save('cleanupSteps', steps.flatMap((step, index) => step.checked ? [index] : []))) {
      $('#progMsg').textContent = 'Progress is shown but could not be saved on this device.';
    }
  };
  steps.forEach(step => step.addEventListener('change', updateProgress));
  updateProgress();
}

if ($('#item')) {
  const items = [
    ['🍌 Banana peel', 'wet'], ['🥔 Potato skins', 'wet'], ['🍃 Tea leaves', 'wet'],
    ['📰 Newspaper', 'dry'], ['🥤 Clean plastic bottle', 'dry'], ['🥫 Empty tin can', 'dry'],
    ['🔋 Used battery', 'danger'], ['💉 Syringe', 'danger'], ['💊 Old medicine', 'danger']
  ];
  let currentItem;
  let score = 0;
  let tries = 0;
  const next = () => {
    let item;
    do { item = items[Math.random() * items.length | 0]; } while (item === currentItem);
    currentItem = item;
    $('#item').textContent = item[0];
  };
  $$('.bin').forEach(bin => {
    bin.onclick = () => {
      const correct = bin.dataset.bin === currentItem[1];
      tries++;
      if (correct) score++;
      $('#score').textContent = score;
      $('#tries').textContent = tries;
      $('#result').textContent = correct
        ? '✅ Correct!'
        : `❌ ${currentItem[0]} goes in the ${currentItem[1] === 'danger' ? 'hazardous' : currentItem[1]} bin.`;
      next();
    };
  });
  next();
}

const form = $('#complaintForm');
if (form) {
  const photoExtensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif'
  };
  const maxPhotoSize = 8 * 1024 * 1024;
  let previewUrl = '';

  $('#gps').onclick = () => {
    const message = $('#gpsMsg');
    if (!navigator.geolocation) {
      message.textContent = 'Location is not supported.';
      return;
    }
    message.textContent = 'Finding you…';
    navigator.geolocation.getCurrentPosition(position => {
      form.elements.gps.value =
        `https://maps.google.com/?q=${position.coords.latitude},${position.coords.longitude}`;
      message.textContent = '✅ Location added';
    }, () => { message.textContent = 'Could not get location. Please type the address.'; });
  };

  $('#photo').onchange = () => {
    const file = $('#photo').files[0];
    const image = $('#preview');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    image.hidden = true;
    $('#photoMsg').textContent = '';
    if (!file) return;
    if (!photoExtensions[file.type]) {
      $('#photoMsg').textContent = 'Choose a JPEG, PNG, WebP, HEIC, or HEIF image.';
      $('#photo').value = '';
      return;
    }
    if (file.size > maxPhotoSize) {
      $('#photoMsg').textContent = 'Choose a photo smaller than 8 MB.';
      $('#photo').value = '';
      return;
    }
    previewUrl = URL.createObjectURL(file);
    image.src = previewUrl;
    image.hidden = false;
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const photoFile = $('#photo').files[0] || null;
    if (photoFile && (!photoExtensions[photoFile.type] || photoFile.size > maxPhotoSize)) {
      $('#photoMsg').textContent = 'Choose a supported image smaller than 8 MB.';
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    submitButton.textContent = 'Submitting…';
    const box = $('#complaintDone');
    box.hidden = false;
    box.replaceChildren(el('p', 'Saving your report securely…'));
    const reportText = `Saaf Karachi complaint\n${data(form).type}\n${data(form).district}: ${data(form).place}\n${data(form).details}\n${data(form).gps}\n${data(form).name}, ${data(form).phone}`;
    let saved = false;
    let report;
    let notification;
    let failureMessage = '';

    try {
      const { user } = await window.saafApi.getSession();
      if (!user) {
        box.replaceChildren(
          el('h2', 'Sign in to submit this report'),
          el('p', 'Your report details are still in the form. Sign in or create an account, then submit again.')
        );
        const signIn = el('a', 'Go to User Login', 'btn');
        signIn.href = 'account.html';
        box.append(signIn);
        box.scrollIntoView();
        return;
      }

      const payload = new FormData(form);
      if (photoFile) payload.set('photo', photoFile, photoFile.name);
      const result = await window.saafApi.request('/api/reports', { method: 'POST', body: payload });
      report = result.report;
      notification = result.notification;
      saved = true;
    } catch (error) {
      failureMessage = error.message;
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Submit Complaint';
    }

    if (!saved) {
      box.replaceChildren(
        el('h2', 'Report not submitted'),
        el('p', failureMessage || 'The report could not be saved. Please try again.')
      );
      box.scrollIntoView();
      return;
    }

    const notificationChannel = notification?.sent ? 'email' : '';
    const notificationError = notification?.error || '';
    box.replaceChildren(
      el('h2', `Complaint ${report.id}`),
      el('p', notification?.sent
        ? 'Your report is saved to your account and an email alert was accepted by the provider.'
        : 'Your report is saved to your account, but the automatic email alert was not sent.')
    );
    sendBox(box, `${reportText}\nReport: ${report.id}`, true, notificationChannel);
    if (notificationError) box.append(el('p', notificationError, 'note'));
    if (photoFile && report.photo_path) {
      box.append(el('p', 'Photo uploaded privately. Only you and the admin team can view it.'));
    }
    if (photoFile && navigator.canShare?.({ files: [photoFile] })) {
      const share = el('button', '📷 Share with photo', 'btn alt');
      share.type = 'button';
      share.onclick = () => navigator.share({ text: reportText, files: [photoFile] }).catch(() => {});
      box.append(el('p', 'Choose a sharing app and send the report to the team.'), share);
    }

    $('#preview').hidden = true;
    form.reset();
    form.elements.gps.value = '';
    $('#gpsMsg').textContent = '';
    $('#photoMsg').textContent = '';
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    box.scrollIntoView();
  };
}

let remoteComplaints = null;
let reportsLastLoaded = null;
async function showList(message = '') {
  const list = $('#list');
  const summary = $('#trackSummary');
  if (remoteComplaints === null) summary.textContent = 'Loading your reports…';

  try {
    const { user } = await window.saafApi.getSession();
    if (!user) {
      remoteComplaints = null;
      reportsLastLoaded = null;
      $('#trackTotal').textContent = '—';
      $('#trackWaiting').textContent = '—';
      $('#trackCleaned').textContent = '—';
      $('#trackUpdated').textContent = 'Sign in to load your latest report information.';
      summary.textContent = 'Sign in to see reports submitted from your account.';
      const prompt = el('p', 'Sign in to view your reports. ', 'panel');
      const signIn = el('a', 'User Login', 'btn');
      signIn.href = 'account.html';
      prompt.append(signIn);
      list.replaceChildren(prompt);
      return;
    }
    if (remoteComplaints === null) {
      remoteComplaints = await window.saafApi.request('/api/reports');
      reportsLastLoaded = new Date();
    }
  } catch (error) {
    $('#trackTotal').textContent = '—';
    $('#trackWaiting').textContent = '—';
    $('#trackCleaned').textContent = '—';
    $('#trackUpdated').textContent = 'Report information could not be refreshed.';
    summary.textContent = `Could not load your reports: ${error.message}`;
    list.replaceChildren();
    return;
  }

  const waitingCount = remoteComplaints.filter(report => report.status === 'Waiting').length;
  const cleanedCount = remoteComplaints.filter(report => report.status === 'Cleaned').length;
  $('#trackTotal').textContent = String(remoteComplaints.length);
  $('#trackWaiting').textContent = String(waitingCount);
  $('#trackCleaned').textContent = String(cleanedCount);
  $('#trackUpdated').textContent = reportsLastLoaded
    ? `Last fetched ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(reportsLastLoaded)}.`
    : 'Report information is up to date.';

  const query = ($('#trackSearch')?.value || '').trim().toLocaleLowerCase();
  const status = $('#statusFilter')?.value || 'all';
  const matches = remoteComplaints.filter(report => {
    const searchable = `${report.id} ${report.type} ${report.place} ${report.district} ${report.details}`.toLocaleLowerCase();
    return (!query || searchable.includes(query)) && (status === 'all' || report.status === status);
  });
  list.replaceChildren();
  summary.textContent =
    message || `${matches.length} shown · ${remoteComplaints.length} total · ${waitingCount} waiting · ${cleanedCount} marked cleaned.`;
  if (!remoteComplaints.length) {
    list.append(el('p', 'No reports yet. Submit a report to see its reference number and status here.', 'panel'));
    return;
  }
  if (!matches.length) {
    list.append(el('p', 'No reports match those filters. Try another search or status.', 'panel'));
    return;
  }

  matches.forEach(report => {
    const cleaned = report.status === 'Cleaned';
    const card = el('article', '', 'card report-card');
    const titleRow = el('div', '', 'report-card-heading');
    titleRow.append(
      el('h3', report.id),
      el('span', cleaned ? 'Marked cleaned' : 'Waiting', `status${cleaned ? ' cleaned' : ''}`)
    );

    const submittedTime = new Date(report.created_at);
    const formattedSubmitted = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(submittedTime);
    const submitted = el('time', `Submitted ${formattedSubmitted}`, 'report-submitted');
    submitted.setAttribute('datetime', report.created_at);

    const facts = el('dl', '', 'report-facts');
    [
      ['Issue', report.type],
      ['Location', report.place],
      ['District', report.district]
    ].forEach(([label, value]) => {
      const fact = el('div', '', 'report-fact');
      fact.append(el('dt', label), el('dd', value || 'Not provided'));
      facts.append(fact);
    });

    const timeline = el('ol', '', 'report-timeline');
    const received = el('li', '', 'complete');
    received.append(el('strong', 'Report submitted'), el('time', formattedSubmitted));
    const current = el('li', '', cleaned ? 'complete' : 'current');
    current.append(
      el('strong', cleaned ? 'Marked cleaned' : 'Waiting for cleanup'),
      el('span', cleaned
        ? 'The current report status is marked cleaned.'
        : 'The report is saved and has not been marked cleaned yet.')
    );
    timeline.append(received, current);

    const details = el('details', '', 'report-details');
    details.append(
      el('summary', 'Additional report details'),
      el('p', report.details || 'No additional details were provided.')
    );

    const button = el('button', cleaned ? '↩ Reopen report' : '✅ Mark cleaned', 'btn');
    button.type = 'button';
    button.onclick = async () => {
      const nextStatus = cleaned ? 'Waiting' : 'Cleaned';
      button.disabled = true;
      try {
        await window.saafApi.request(`/api/reports/${encodeURIComponent(report.id)}`, {
          method: 'PATCH',
          body: { status: nextStatus }
        });
        report.status = nextStatus;
        reportsLastLoaded = new Date();
        showList();
      } catch (error) {
        showList(`Could not update this report: ${error.message}`);
      } finally {
        button.disabled = false;
      }
    };

    card.append(
      el('div', cleaned ? '✨' : '📍', 'ico'),
      titleRow,
      submitted,
      facts,
      timeline,
      details
    );
    const mapUrl = /^https:\/\/maps\.google\.com\/\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(report.gps || '')
      ? report.gps
      : '';
    if (mapUrl) {
      const map = el('a', 'Open reported map location');
      map.href = mapUrl;
      map.target = '_blank';
      map.rel = 'noopener';
      card.append(map);
    }
    if (report.photo_path) window.saafViewReportPhoto(card, report.id);
    card.append(button);
    list.append(card);
  });
}

if ($('#list')) {
  showList();
  $('#trackSearch').addEventListener('input', () => showList());
  $('#statusFilter').addEventListener('change', () => showList());
  $('#refreshReports').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    button.textContent = 'Refreshing…';
    remoteComplaints = null;
    await showList();
    button.disabled = false;
    button.textContent = '↻ Refresh reports';
  });
}

if ($('#volForm')) $('#volForm').onsubmit = event => {
  event.preventDefault();
  const volunteer = data(event.target);
  const box = $('#volMsg');
  const saved = save('volunteer', volunteer);
  box.replaceChildren(el('b', saved
    ? `Welcome, ${volunteer.name}! 🎉 Your details are saved on this device.`
    : 'Your details could not be saved on this device.'));
  sendBox(box, `New volunteer: ${volunteer.name}, ${volunteer.phone}, ${volunteer.area}, ${volunteer.role}, ${volunteer.day}`, saved);
};

if ($('#donForm')) {
  $('#account').textContent = PAYMENT_INFO;
  const showImpact = () => {
    const amount = Number($('#amt').value);
    $('#impact').textContent = amount >= 100
      ? `Rs ${amount.toLocaleString()} is about ${Math.max(1, Math.floor(amount / 500))} cleaning kit(s), at an example price of Rs 500 each.`
      : '';
    $$('.chip').forEach(chip => chip.classList.toggle('on', Number(chip.dataset.amt) === amount));
  };
  $('#amt').oninput = showImpact;
  $$('.chip').forEach(chip => {
    chip.onclick = () => { $('#amt').value = chip.dataset.amt; showImpact(); };
  });
  $('#donForm').onsubmit = event => {
    event.preventDefault();
    const donation = data(event.target);
    const box = $('#donMsg');
    const saved = save('donation', donation);
    box.replaceChildren(el('b', saved
      ? `Thank you, ${donation.name}! Your pledge of Rs ${donation.amount} is saved on this device. No money was taken.`
      : 'Your pledge could not be saved on this device. No money was taken.'));
    sendBox(box, `Donation pledge: ${donation.name}, Rs ${donation.amount}`, saved);
  };
}

if ($('#copy')) $('#copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#letter').value);
    $('#copyMsg').textContent = 'Copied!';
  } catch {
    $('#letter').select();
    $('#copyMsg').textContent = 'Selected. Press Ctrl+C or long-press to copy.';
  }
};

if ($('#contactForm')) $('#contactForm').onsubmit = event => {
  event.preventDefault();
  const contact = data(event.target);
  if (whatsappNumber) window.open(wa(`${contact.name}: ${contact.message}`), '_blank', 'noopener');
  $('#contactMsg').textContent = whatsappNumber
    ? 'Review your message and press Send in WhatsApp.'
    : '⚠️ Not sent: the team number has not been added yet.';
};
