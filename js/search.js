// The city search box: suggestions as you type, arrow keys, Enter to go.

import { WeatherError, searchPlaces } from './api.js';

const PAUSE = 220;

export function createSearch({ form, input, popup, list, note, onPick }) {
  let matches = [];
  let matchesFor = '';
  let active = -1;
  let timer = 0;
  let request = null;

  function close() {
    clearTimeout(timer);
    popup.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function open() {
    popup.hidden = false;
    input.setAttribute('aria-expanded', String(matches.length > 0));
  }

  function highlight(index) {
    active = index;
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === index)));
    if (index >= 0) input.setAttribute('aria-activedescendant', list.children[index].id);
    else input.removeAttribute('aria-activedescendant');
  }

  function choose(place) {
    request?.abort();
    close();
    input.value = '';
    matches = [];
    matchesFor = '';
    input.blur();
    onPick(place);
  }

  function show(places, message = '') {
    matches = places;
    note.textContent = message;
    list.replaceChildren(...places.map((place, i) => {
      const item = document.createElement('li');
      item.id = `match-${i}`;
      item.setAttribute('role', 'option');
      const name = document.createElement('strong');
      name.textContent = place.name;
      const region = document.createElement('span');
      region.textContent = place.region;
      item.append(name, region);
      // mousedown would take focus away and close the list before the click
      item.addEventListener('mousedown', (event) => event.preventDefault());
      item.addEventListener('click', () => choose(place));
      return item;
    }));
    highlight(-1);
    // Results can land after you've clicked away, don't pop up then.
    if ((places.length || message) && form.contains(document.activeElement)) open(); else close();
  }

  // Returns the matches, or null if something newer took over.
  async function look() {
    clearTimeout(timer);
    request?.abort();
    const query = input.value.trim();
    if (query.length < 2) {
      matchesFor = '';
      show([]);
      return null;
    }
    const current = new AbortController();
    request = current;
    try {
      const places = await searchPlaces(query, { signal: current.signal });
      if (current.signal.aborted) return null;
      matchesFor = query;
      show(places, places.length ? '' : `No city called “${query}”. Check the spelling, or try a bigger one nearby.`);
      return places;
    } catch (error) {
      if (current.signal.aborted) return null;
      matchesFor = '';
      show([], error instanceof WeatherError ? error.message : 'Search broke. Try again.');
      return null;
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(look, PAUSE);
  });
  input.addEventListener('focus', () => {
    if (matches.length) open();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      request?.abort();
      close();
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
      event.preventDefault();
      open();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      highlight(active === -1 && step === -1 ? matches.length - 1 : (active + step + matches.length) % matches.length);
    }
  });
  form.addEventListener('focusout', (event) => {
    if (!form.contains(event.relatedTarget)) close();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (active >= 0) return choose(matches[active]);
    // Enter can beat the suggestions, so don't pick from a stale list.
    const places = matchesFor && matchesFor === input.value.trim() ? matches : await look();
    if (places?.length) choose(places[0]);
  });
}
