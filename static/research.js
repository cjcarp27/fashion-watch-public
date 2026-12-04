// Fashion Watch's own research: the self-collected cases (data/self-collected/*.csv, served by /api/research).
// Used on two pages: the homepage Featured list and the first tab of the Incidents Database.
// Clicking a case opens a profile card with every field of its row.
(function () {
	var STATUS_ORDER = ['Convicted', 'Criminal charges pending', 'Charged; outcome not found', 'Charged; died before trial', 'Charged; charge dismissed',
		'Civil suit / settlement', 'Internal investigation / settlement', 'Allegation; abuser separately convicted', 'Allegation only'];

	// Profile card sections: [heading, [[label, key, optional link key(s)], ...]]
	var SECTIONS = [
		['The allegation', [
			['Alleged abuser', 'abuser'], ['Role', 'abuser_role'], ['Company', 'company', 'company_link'],
			['Handle (as posted)', 'handle'],
			['Alleged victim / accuser', 'accuser'], ['Accuser identity', 'accuser_identity'],
			['What is alleged', 'allegation'], ['Alleged period', 'period'], ['Response / denial', 'denied']]],
		['Where', [['Where it happened', 'location'], ['Target jurisdiction', 'jurisdiction'], ['Location source', 'location_source']]],
		['Court record', [
			['Case(s)', 'court_cases'], ['Court / docket no.', 'docket_no'], ['Filed', 'filed'], ['Case status', 'case_status'],
			['Link confidence', 'case_confidence'], ['Why this case is linked', 'case_why'],
			['Docket', 'docket_link'], ['Docket 2', 'docket_link_2'], ['Docket 3', 'docket_link_3']]],
		['Updates', [['Latest', 'update'], ['Update source', 'update_link']]],
		// "Source" is the Source column's text, linked to the address behind the Source Link column.
		['Sources', [['Source', 'source', 'source_link_url'], ['Additional source', 'additional_link']]]
	];
	var USED = {};
	SECTIONS.forEach(function (s) { s[1].forEach(function (f) { USED[f[1]] = 1; if (f[2]) USED[f[2]] = 1; }); });

	var rows = null;
	function el(tag, attrs, children) {
		var node = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
		(children || []).forEach(function (c) { if (c !== null && c !== undefined && c !== '') node.append(c); });
		return node;
	}
	function load() {
		if (rows) return Promise.resolve(rows);
		return fetch('api/research').then(function (r) { return r.json(); }).then(function (d) {
			if (d.error) throw new Error(d.error);
			rows = d.rows;
			return rows;
		});
	}
	function title(r) { return r.abuser || r.company || 'Case ' + r.id; }
	function snippet(text, n) { return text && text.length > n ? text.slice(0, n).replace(/\s+\S*$/, '') + '…' : text; }
	function statusBadge(r) { return el('span', { class: 'fw-badge fw-status fw-status--' + (STATUS_ORDER.indexOf(r.status) + 1) }, [r.status]); }
	function verifyBadge(r) { return r.verification ? el('span', { class: 'fw-badge fw-verify' }, [r.verification]) : null; }

	// A linked spreadsheet cell arrives as its text plus "<key>_url", the address behind it (see serve.py).
	function value(text, link) {
		if (/^https?:\/\//.test(text)) return el('a', { class: 'text-link', href: text, target: '_blank', rel: 'noopener' }, [text]);
		if (link && /^https?:\/\//.test(link)) return el('a', { class: 'text-link', href: link, target: '_blank', rel: 'noopener' }, [text]);
		return text;
	}

	// ---- the profile card ----
	var dialog;
	function openProfile(r) {
		if (!dialog) {
			dialog = el('dialog', { class: 'fw-profile', 'aria-label': 'Case profile' });
			dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
			dialog.addEventListener('close', function () { history.replaceState(null, '', location.pathname + location.search); });
			document.body.append(dialog);
		}
		var close = el('button', { class: 'fw-profile__close', 'aria-label': 'Close' }, ['×']);
		close.addEventListener('click', function () { dialog.close(); });
		var body = el('div', { class: 'fw-profile__body' }, SECTIONS.map(function (s) {
			var fields = s[1].filter(function (f) { return r[f[1]]; });
			if (!fields.length) return null;
			return el('section', { class: 'fw-profile__section' }, [
				el('h3', { class: 'heading-table' }, [s[0]]),
				el('dl', { class: 'fw-profile__fields' }, fields.map(function (f) {
					return el('div', { class: 'fw-profile__row' }, [
						el('dt', { class: 'database-card-table__label database-card-table__label--bold' }, [f[0]]),
						el('dd', { class: 'database-card-table__value' }, [value(r[f[1]], r[f[1] + '_url'] || (f[2] ? r[f[2]] : ''))])
					]);
				}))
			]);
		}));
		dialog.replaceChildren(close,
			el('header', { class: 'fw-profile__head' }, [
				el('p', { class: 'fw-profile__company' }, [r.company]),
				el('h2', { class: 'fw-profile__name' }, [title(r)]),
				el('p', { class: 'fw-profile__badges' }, [statusBadge(r), verifyBadge(r)])
			]), body);
		history.replaceState(null, '', location.pathname + location.search + '#case-' + r.id);
		if (!dialog.open) dialog.showModal();
		dialog.scrollTop = 0;
	}
	function openFromHash() {
		var m = /^#case-(\d+)$/.exec(location.hash);
		if (m) load().then(function (all) { var r = all.filter(function (x) { return x.id === +m[1]; })[0]; if (r) openProfile(r); });
	}

	// ---- homepage: the Featured list ----
	// Named brands and agencies with more than one case, best-documented case of each: verified in coverage,
	// furthest along (conviction, charges, suit), one per company.
	function featured(list) {
		load().then(function (all) {
			var count = {}, seen = {};
			all.forEach(function (r) { count[r.company] = (count[r.company] || 0) + 1; });
			var picks = all.filter(function (r) {
				return r.verification === 'Verified in coverage' && r.abuser && r.status !== 'Allegation only' &&
					count[r.company] > 1 && !/^(Independent|Non-branded|Unnamed|Fake)/.test(r.company);
			}).sort(function (a, b) {
				return STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || count[b.company] - count[a.company] ||
					(b.allegation || '').length - (a.allegation || '').length;
			}).filter(function (r) { if (seen[r.company]) return false; seen[r.company] = 1; return true; }).slice(0, 8);
			list.replaceChildren.apply(list, picks.map(function (r) {
				var open = el('button', { class: 'fw-case-card__open' }, [title(r)]);
				var card = el('article', { class: 'incident-card incident-card-small fw-case-card' }, [
					el('div', { class: 'incident-card--inner' }, [
						el('p', { class: 'fw-case-card__company' }, [r.company]),
						el('h3', { class: 'card-title card-title-small' }, [open]),
						el('p', {}, [statusBadge(r)]),
						el('p', { class: 'fw-case-card__text' }, [snippet(r.allegation, 180)]),
						el('p', { class: 'fw-case-card__meta' }, [[r.period, r.location].filter(Boolean).join(' · ')])
					])
				]);
				card.addEventListener('click', function (e) { if (e.target.tagName !== 'A') openProfile(r); });
				return el('li', { class: 'article-carousel__item' }, [card]);
			}));
			window.dispatchEvent(new Event('resize'));
		}).catch(function (e) {
			list.replaceChildren(el('li', { class: 'incidents-status' }, ['Could not load cases: ' + e.message + '. Start the site with: .venv/bin/python web/serve.py']));
		});
		openFromHash();
	}

	// ---- database tab: search, filters, list ----
	function database(root) {
		var q = root.querySelector('#research-search'), status = root.querySelector('#research-status'),
			verify = root.querySelector('#research-verify'), company = root.querySelector('#research-company'),
			count = root.querySelector('#research-count'), results = root.querySelector('#research-results'),
			more = root.querySelector('#research-more'), PAGE = 25, shown = PAGE, hit = [];
		function options(select, label, values) {
			select.replaceChildren.apply(select, [el('option', { value: '' }, [label])].concat(values.map(function (v) {
				return el('option', { value: v[0] }, [v[0] + ' (' + v[1] + ')']);
			})));
		}
		function tally(all, key, order) {
			var n = {};
			all.forEach(function (r) { if (r[key]) n[r[key]] = (n[r[key]] || 0) + 1; });
			var names = Object.keys(n);
			names.sort(order ? function (a, b) { return order.indexOf(a) - order.indexOf(b); } : function (a, b) { return n[b] - n[a] || a.localeCompare(b); });
			return names.map(function (k) { return [k, n[k]]; });
		}
		function render(all) {
			var words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
			// Listed by where the case stands (STATUS_ORDER: convictions first, allegations last), then fully
			// verified cases before partly verified ones, then by company name.
			var rank = function (r) { var i = STATUS_ORDER.indexOf(r.status); return (i < 0 ? STATUS_ORDER.length : i) * 2 + (r.verification === 'Verified in coverage' ? 0 : 1); };
			hit = all.slice().sort(function (a, b) { return rank(a) - rank(b) || (a.company || '').localeCompare(b.company || '') || title(a).localeCompare(title(b)); }).filter(function (r) {
				if (status.value && r.status !== status.value) return false;
				if (verify.value && r.verification !== verify.value) return false;
				if (company.value && r.company !== company.value) return false;
				// search the words a visitor can read: not the link addresses, not the id
				var text = Object.keys(r).filter(function (k) { return k !== 'id' && !/_url$/.test(k); }).map(function (k) { return r[k]; }).join(' ').toLowerCase();
				return words.every(function (w) { return text.indexOf(w) >= 0; });
			});
			count.textContent = hit.length + (hit.length === 1 ? ' case' : ' cases') + (hit.length === all.length ? '' : ' of ' + all.length);
			shown = PAGE;
			draw();
		}
		// The list is revealed PAGE cases at a time; "Load more cases" shows the next PAGE.
		function draw() {
			more.hidden = shown >= hit.length;
			results.replaceChildren.apply(results, hit.slice(0, shown).map(function (r) {
				var a = el('button', { class: 'fw-case-row__open' }, [title(r) + (r.company ? ' — ' + r.company : '')]);
				var row = el('article', { class: 'incident-database-card fw-case-row' }, [
					el('div', { class: 'incident-database-card__section' }, [
						el('h3', { class: 'card-title-database incident-database-card__title' }, [a]),
						el('p', { class: 'fw-case-row__badges' }, [statusBadge(r), verifyBadge(r)]),
						el('p', { class: 'fw-case-row__text' }, [snippet(r.allegation, 260)]),
						el('p', { class: 'fw-case-card__meta' }, [[r.period, r.location].filter(Boolean).join(' · ')])
					])
				]);
				row.addEventListener('click', function () { openProfile(r); });
				return row;
			}));
		}
		load().then(function (all) {
			options(status, 'Any status', tally(all, 'status', STATUS_ORDER));
			options(verify, 'Any verification', tally(all, 'verification'));
			options(company, 'Any company', tally(all, 'company'));
			var go = function () { render(all); };
			more.addEventListener('click', function () { shown += PAGE; draw(); });
			[status, verify, company].forEach(function (s) { s.addEventListener('change', go); });
			q.addEventListener('input', go);
			root.querySelector('#research-form').addEventListener('submit', function (e) { e.preventDefault(); go(); });
			go();
			openFromHash();
		}).catch(function (e) {
			count.textContent = 'Could not load cases: ' + e.message + '. Start the site with: .venv/bin/python web/serve.py';
		});
	}

	window.FWResearch = { featured: featured, database: database };
})();
