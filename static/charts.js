// The three homepage charts, drawn from /api/charts (one BigQuery view per chart).
// Every bar and country is a link to the Incidents Database with that filter applied.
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
	// Map shading: one hue, darker = more stories. The steps stay the same for every year.
	var STEPS = [
		{ min: 100, color: '#000000', label: '100+' },
		{ min: 50, color: '#404040', label: '50–99' },
		{ min: 20, color: '#757575', label: '20–49' },
		{ min: 5, color: '#a6a6a6', label: '5–19' },
		{ min: 1, color: '#d0d0d0', label: '1–4' }
	];
	var NO_STORIES = '#f1f1f1';
	var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	var SVG = 'http://www.w3.org/2000/svg';
	var $ = function (id) { return document.getElementById(id); };
	var root = $('charts');
	if (!root) return;
	var year = '', data = null, world = null;

	function el(tag, attrs, children) {
		var node = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
		(children || []).forEach(function (c) { if (c !== null && c !== undefined) node.append(c); });
		return node;
	}
	function svg(tag, attrs, children) {
		var node = document.createElementNS(SVG, tag);
		Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
		(children || []).forEach(function (c) { if (c) node.append(c); });
		return node;
	}
	function stories(n) { return n.toLocaleString() + (n === 1 ? ' story' : ' stories'); }
	function database(params) {
		if (year) {
			if (!params.from) params.from = year + '-01-01';
			if (!params.to) params.to = year + '-12-31';
		}
		return 'all-incidents.html?' + new URLSearchParams(params).toString();
	}

	// One tooltip shared by all charts: it follows the pointer over any mark with data-tip.
	var tip = el('div', { class: 'fw-tip', hidden: '' });
	document.body.append(tip);
	root.addEventListener('pointermove', function (e) {
		var mark = e.target.closest('[data-tip]');
		if (!mark) { tip.hidden = true; return; }
		tip.textContent = mark.getAttribute('data-tip');
		tip.hidden = false;
		var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
		tip.style.left = x + window.scrollX + 'px';
		tip.style.top = e.clientY + window.scrollY - tip.offsetHeight - 10 + 'px';
	});
	root.addEventListener('pointerleave', function () { tip.hidden = true; });

	function table(id, headers, rows) {
		$(id).replaceChildren(el('table', { class: 'fw-table' }, [
			el('thead', {}, [el('tr', {}, headers.map(function (h) { return el('th', {}, [h]); }))]),
			el('tbody', {}, rows.map(function (r) { return el('tr', {}, r.map(function (c) { return el('td', {}, [String(c)]); })); }))
		]));
	}

	// ---- Stories per month: columns ----
	function drawMonths() {
		var counts = {};
		data.months.forEach(function (m) { counts[m.month.slice(0, 7)] = m.n; });
		var keys = Object.keys(counts).sort();
		if (!keys.length) { $('chart-months').replaceChildren(el('p', { class: 'fw-note' }, ['No stories.'])); return; }
		// every month in the range, including months with no stories
		var first = year ? year + '-01' : keys[0], last = year ? year + '-12' : keys[keys.length - 1];
		var months = [], y = +first.slice(0, 4), m = +first.slice(5);
		while (true) {
			var key = y + '-' + (m < 10 ? '0' : '') + m;
			months.push({ key: key, y: y, m: m, n: counts[key] || 0 });
			if (key === last) break;
			m++; if (m > 12) { m = 1; y++; }
		}
		var W = Math.max($('chart-months').clientWidth, 300), H = 260, left = 34, bottom = 24, top = 10;
		var plotW = W - left, plotH = H - top - bottom;
		var max = Math.max.apply(null, months.map(function (d) { return d.n; }));
		var step = [1, 2, 5, 10, 20, 25, 50, 100].filter(function (s) { return max / s <= 5; })[0] || 200;
		var topValue = Math.ceil(max / step) * step || step;
		var band = plotW / months.length, bar = Math.max(1, Math.min(24, band - 2));
		var g = svg('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Column chart of stories per month' });
		for (var v = 0; v <= topValue; v += step) {
			var gy = top + plotH - (v / topValue) * plotH;
			g.append(svg('line', { x1: left, x2: W, y1: gy, y2: gy, class: v ? 'fw-grid' : 'fw-axis' }));
			g.append(svg('text', { x: left - 6, y: gy + 4, 'text-anchor': 'end', class: 'fw-tick' }, [String(v)]));
		}
		months.forEach(function (d, i) {
			var x = left + i * band, h = (d.n / topValue) * plotH, r = Math.min(4, bar / 3, h);
			var bx = x + (band - bar) / 2, by = top + plotH - h;
			var lastDay = new Date(d.y, d.m, 0).getDate();
			var link = svg('a', { href: database({ from: d.key + '-01', to: d.key + '-' + lastDay }), class: 'fw-mark', 'data-tip': MONTHS[d.m - 1] + ' ' + d.y + ': ' + stories(d.n), 'aria-label': MONTHS[d.m - 1] + ' ' + d.y + ', ' + stories(d.n) });
			link.append(svg('rect', { x: x, y: top, width: band, height: plotH, fill: 'transparent' }));  // the whole band is the hover target
			if (d.n) link.append(svg('path', { class: 'fw-bar', d: 'M' + bx + ',' + (by + h) + 'V' + (by + r) + 'q0,' + -r + ' ' + r + ',' + -r + 'H' + (bx + bar - r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + (by + h) + 'Z' }));
			g.append(link);
			// all time: a year at each January (and at the first month, unless January follows closely)
			var label = year ? MONTHS[d.m - 1] : (d.m === 1 || (i === 0 && (13 - d.m) * band > 40) ? String(d.y) : '');
			if (label && (year ? band >= 26 || i % 2 === 0 : true)) {
				g.append(svg('text', { x: year ? x + band / 2 : x, y: H - 6, 'text-anchor': year ? 'middle' : 'start', class: 'fw-tick' }, [label]));
			}
		});
		$('chart-months').replaceChildren(g);
		table('table-months', ['Month', 'Stories'], months.map(function (d) { return [MONTHS[d.m - 1] + ' ' + d.y, d.n]; }));
	}

	// ---- Stories by category: horizontal bars ----
	function drawCategories() {
		var max = Math.max.apply(null, data.categories.map(function (c) { return c.n; }).concat([1]));
		$('chart-categories').replaceChildren(el('div', { class: 'fw-hbars' }, data.categories.map(function (c) {
			var name = CATEGORIES[c.category] || c.category;
			return el('a', { class: 'fw-hbar fw-mark', href: database({ category: c.category }), 'data-tip': name + ': ' + stories(c.n) }, [
				el('span', { class: 'fw-hbar__label category category-' + c.category }, [name]),
				el('span', { class: 'fw-hbar__track' }, [
					el('span', { class: 'fw-hbar__fill', style: 'width:' + (c.n / max * 100).toFixed(1) + '%' }),
					el('span', { class: 'fw-hbar__value' }, [c.n.toLocaleString()])
				])
			]);
		})));
		table('table-categories', ['Category', 'Stories'], data.categories.map(function (c) { return [CATEGORIES[c.category] || c.category, c.n]; }));
	}

	// ---- Countries mentioned: shaded world map ----
	function drawMap() {
		var counts = {}, none = 0;
		data.countries.forEach(function (c) { if (c.country) counts[c.country] = c.n; else none = c.n; });
		var drawn = {};
		var g = svg('svg', { viewBox: '0 0 ' + world.width + ' ' + world.height, role: 'img', 'aria-label': 'World map shaded by number of stories mentioning each country', class: 'fw-map' });
		world.countries.forEach(function (c) {
			var n = counts[c.name] || 0;
			drawn[c.name] = true;
			var step = STEPS.filter(function (s) { return n >= s.min; })[0];
			var shape = svg('path', { d: c.d, fill: step ? step.color : NO_STORIES, class: 'fw-country' });
			if (!n) { shape.setAttribute('data-tip', c.name + ': no stories'); g.append(shape); return; }
			var link = svg('a', { href: database({ country: c.name }), 'data-tip': c.name + ': ' + stories(n), 'aria-label': c.name + ', ' + stories(n) });
			link.append(shape);
			g.append(link);
		});
		var offMap = data.countries.filter(function (c) { return c.country && !drawn[c.country]; });
		var notes = [];
		if (offMap.length) notes.push('Too small to draw: ' + offMap.map(function (c) { return c.country + ' (' + c.n + ')'; }).join(', ') + '.');
		if (none) notes.push(stories(none) + ' mention no country.');
		$('chart-map').replaceChildren(g,
			el('div', { class: 'fw-legend' }, [el('span', { class: 'fw-legend__title' }, ['Stories'])].concat(
				STEPS.slice().reverse().map(function (s) {
					return el('span', { class: 'fw-legend__item' }, [el('span', { class: 'fw-legend__swatch', style: 'background:' + s.color }), s.label]);
				}))),
			el('p', { class: 'fw-note' }, [notes.join(' ')]));
		table('table-countries', ['Country mentioned', 'Stories'], data.countries.map(function (c) { return [c.country || '(none)', c.n]; }));
	}

	function draw() { drawMonths(); drawCategories(); drawMap(); }

	function load() {
		var charts = fetch('api/charts' + (year ? '?year=' + year : '')).then(function (r) { return r.json(); });
		var map = world ? Promise.resolve(world) : fetch('static/world.json').then(function (r) { return r.json(); });
		Promise.all([charts, map]).then(function (got) {
			if (got[0].error) throw new Error(got[0].error);
			data = got[0]; world = got[1];
			var total = data.months.reduce(function (sum, m) { return sum + m.n; }, 0);
			$('chart-status').textContent = stories(total) + (year ? ' first reported in ' + year : ' since September 2019') + '. Collected automatically from news headlines and not yet reviewed.';
			$('charts-sql').textContent = data.sql;
			var years = $('chart-years');
			if (years.children.length === 1) {
				data.years.forEach(function (y) { years.append(el('button', { class: 'btn btn-bordered', 'aria-pressed': 'false', 'data-year': y }, [el('p', {}, [String(y)])])); });
			}
			draw();
		}).catch(function (e) {
			$('chart-status').textContent = e instanceof TypeError
				? 'Charts load from BigQuery. Start the site with: .venv/bin/python web/serve.py'
				: 'Could not load charts: ' + e.message;
		});
	}

	$('chart-years').addEventListener('click', function (e) {
		var button = e.target.closest('button');
		if (!button) return;
		year = button.getAttribute('data-year');
		$('chart-years').querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
		load();
	});
	var resizing;
	window.addEventListener('resize', function () { clearTimeout(resizing); resizing = setTimeout(function () { if (data) drawMonths(); }, 150); });
	load();
})();
