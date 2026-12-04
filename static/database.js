// The Incidents Database page: a skin over the BigQuery view web.v_incidents.
// The filters live in the page address (?search=&category=&from=&to=&country=&sort=),
// so any filtered list can be bookmarked or shared; /api/incidents turns them into one query.
(function () {
	var CATEGORIES = {
		industry_tied: 'Tied to the Industry',
		sexual_assault: 'Sexual Assault',
		sexual_harassment: 'Sexual Harassment',
		trafficking: 'Trafficking / Exploitation',
		labor_abuse: 'Labor Abuse',
		other_abuse: 'Other Abuse',
		minor: 'Abuse of a Minor',
		criminal_charge: 'Criminal Charge',
		civil_lawsuit: 'Civil Lawsuit',
		other_incident: 'Other Incident'
	};
	var PAGE = 20;
	var $ = function (id) { return document.getElementById(id); };
	var state = new URLSearchParams(location.search);
	// What the API is asked for: the filters in the address ("category=all" in an old link means no category filter).
	function query() {
		var params = new URLSearchParams(state);
		params.delete('source');
		if (params.get('category') === 'all') params.delete('category');
		return params;
	}
	var shown = 0;

	function el(tag, attrs, children) {
		var node = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
		(children || []).forEach(function (c) { if (c !== null && c !== undefined) node.append(c); });
		return node;
	}
	function longDate(iso) {
		return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
	}
	function get(path, params) {
		return fetch(path + '?' + params.toString()).then(function (res) { return res.json(); }).then(function (data) {
			if (data.error) throw new Error(data.error);
			return data;
		});
	}
	function selected() { return (state.get('category') || '').split(',').filter(function (c) { return c && c !== 'all'; }); }

	// Change one filter, put it in the address bar, and reload the list.
	function set(name, value) {
		if (value) state.set(name, value); else state.delete(name);
		history.replaceState(null, '', '?' + state.toString());
		load();
	}

	function row(label, value) {
		return el('div', { class: 'database-card-table__row database-card-table__row--inline' }, [
			el('dt', { class: 'database-card-table__label database-card-table__label--bold' }, [label]),
			el('dd', { class: 'database-card-table__value' }, [value])
		]);
	}

	function card(r) {
		var cats = r.categories.length ? r.categories : ['other_incident'];
		var articles = el('div', { class: 'fw-articles', hidden: '' });
		// "12 outlets" opens the list of articles; on phones "Show More" opens the details first.
		var showArticles = el('button', { class: 'fw-link-button', 'aria-expanded': 'false' }, [r.n_outlets + (r.n_outlets === 1 ? ' outlet' : ' outlets')]);
		showArticles.addEventListener('click', function () {
			articles.hidden = !articles.hidden;
			showArticles.setAttribute('aria-expanded', String(!articles.hidden));
			if (!articles.hidden && !articles.childNodes.length) loadArticles(r, articles);
		});
		var toggle = el('button', { class: 'disclose-summary incident-database-card__details-toggle', 'aria-expanded': 'false' }, ['Show More']);
		var details = el('div', { class: 'incident-database-card__details-container database-card-table__container', 'data-visible': 'false' }, [
			el('div', { class: 'incident-database-card__main-details' }, [
				el('h3', { class: 'heading-table incident-database-card__details-title' }, ['Incident Details']),
				el('dl', { class: 'database-card-table__incident-details' }, [
					row('First reported', longDate(r.first_published)),
					r.last_published !== r.first_published ? row('Last reported', longDate(r.last_published)) : null,
					row('Reported by', showArticles),
					r.location ? row('Place mentioned', r.location) : null,
					row('Source', el('a', { class: 'text-link', href: r.url, target: '_blank', rel: 'noopener' }, [r.domain]))
						// The "In the network" row (r.links, names also in the graph) is off while the Analysis page is parked.
				])
			])
		]);
		var categoryDetails = el('div', { class: 'incident-database-card__category-details database-card-table__container', 'data-visible': 'false' }, [
			el('dl', { class: 'database-card-table__category-details' }, cats.map(function (c) {
				return el('h3', { class: 'heading-table category category-' + c }, [CATEGORIES[c] || c]);
			}))
		]);
		toggle.addEventListener('click', function () {
			var open = toggle.getAttribute('aria-expanded') !== 'true';
			toggle.setAttribute('aria-expanded', String(open));
			toggle.textContent = open ? 'Show Less' : 'Show More';
			details.setAttribute('data-visible', String(open));
			categoryDetails.setAttribute('data-visible', String(open));
		});
		return el('article', { class: 'incident-database-card' }, [
			el('div', { class: 'incident-database-card__section' }, [
				el('a', { class: 'incident-database-card__title-link', href: r.url, target: '_blank', rel: 'noopener' }, [
					el('h3', { class: 'card-title-database incident-database-card__title' },
						cats.map(function (c) { return el('span', { class: 'category category-' + c, title: CATEGORIES[c] || c }); }).concat([' ' + r.title]))
				])
			]),
			toggle, details, categoryDetails, articles
		]);
	}

	// The outlets behind one incident, from the view web.v_incident_articles.
	function loadArticles(r, box) {
		box.append(el('p', { class: 'fw-note' }, ['Loading articles…']));
		get('api/articles', new URLSearchParams({ incident_id: r.incident_id })).then(function (data) {
			box.replaceChildren(
				el('h3', { class: 'heading-table' }, ['Articles (' + data.rows.length + ')']),
				el('ul', { class: 'fw-article-list' }, data.rows.map(function (a) {
					return el('li', {}, [
						el('time', { datetime: a.published_date }, [a.published_date]), ' ',
						el('span', { class: 'fw-article-domain' }, [a.domain]), ' ',
						el('a', { class: 'text-link', href: a.url, target: '_blank', rel: 'noopener' }, [a.title])
					]);
				}))
			);
		}).catch(function (e) { box.replaceChildren(el('p', { class: 'fw-note' }, ['Could not load articles: ' + e.message])); });
	}

	function loadFilters() {
		get('api/filters', query()).then(function (data) {
			var chosen = selected();
			$('category-filters').replaceChildren.apply($('category-filters'), data.categories.map(function (c) {
				var input = el('input', { class: 'category-checkbox--input', id: 'cat-' + c.category, type: 'checkbox' });
				input.checked = chosen.indexOf(c.category) >= 0;
				input.addEventListener('change', function () {
					var now = selected().filter(function (x) { return x !== c.category; });
					if (input.checked) now.push(c.category);
					set('category', now.join(','));
				});
				return el('div', { class: 'category-checkbox' }, [input,
					el('label', { for: 'cat-' + c.category, class: 'category-checkbox--label' }, [
						el('span', { class: 'category category-' + c.category }, [CATEGORIES[c.category] || c.category]),
						el('span', {}, [String(c.n)])
					])
				]);
			}));
			var country = $('filter-country');
			country.replaceChildren.apply(country, [el('option', { value: '' }, ['Any country'])].concat(data.countries.map(function (c) {
				return el('option', { value: c.country }, [c.country + ' (' + c.n + ')']);
			})));
			country.value = state.get('country') || '';
		}).catch(function () {});
	}

	function loadPage(reset) {
		if (reset) { shown = 0; $('results').replaceChildren(); }
		var params = query();
		params.set('limit', PAGE);
		params.set('offset', shown);
		return get('api/incidents', params).then(function (data) {
			data.rows.forEach(function (r) { $('results').append(card(r)); });
			shown += data.rows.length;
			$('result-count').textContent = data.total.toLocaleString() + (data.total === 1 ? ' incident' : ' incidents') + (data.node_name ? ' naming ' + data.node_name : '');
			$('load-more').hidden = shown >= data.total;
		}).catch(function (e) {
			$('result-count').textContent = e.message.indexOf('Failed to fetch') >= 0 || e instanceof TypeError
				? 'Incidents load from BigQuery. Start the site with: .venv/bin/python web/serve.py'
				: 'Could not load incidents: ' + e.message;
			$('load-more').hidden = true;
		});
	}

	function load() { loadFilters(); loadPage(true); }

	// Controls: set their starting values from the address, then listen for changes.
	$('primary-search-bar').value = state.get('search') || '';
	$('filter-from').value = state.get('from') || '';
	$('filter-to').value = state.get('to') || '';
	$('sort-select').value = state.get('sort') || 'newest';
	$('search-form').addEventListener('submit', function (e) { e.preventDefault(); set('search', $('primary-search-bar').value.trim()); });
	$('filter-from').addEventListener('change', function () { set('from', $('filter-from').value); });
	$('filter-to').addEventListener('change', function () { set('to', $('filter-to').value); });
	$('filter-country').addEventListener('change', function () { set('country', $('filter-country').value); });
	$('sort-select').addEventListener('change', function () { set('sort', $('sort-select').value === 'newest' ? '' : $('sort-select').value); });
	$('load-more').addEventListener('click', function () { loadPage(false); });
	var filterToggle = document.querySelector('.mobile-filter-toggle');
	filterToggle.addEventListener('click', function () {
		var open = $('database-filters').getAttribute('data-visible') !== 'true';
		$('database-filters').setAttribute('data-visible', String(open));
		filterToggle.setAttribute('aria-expanded', String(open));
	});
	load();
})();
