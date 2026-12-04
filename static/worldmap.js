// The world map of incidents by country mentioned, used on the homepage and the Metrics page.
// FWMap(box, world, counts, onCountry): draws into `box`. `world` is static/world.json (Natural Earth outlines),
// `counts` is { country name: incidents }. One hue, darker = more. onCountry(path, label) is optional (tooltips).
// Returns the names that have incidents but are too small to appear on the map.
window.FWMap = function (box, world, counts, onCountry) {
	var STEPS = [[100, '#000000', '100+'], [50, '#404040', '50-99'], [20, '#757575', '20-49'], [5, '#a6a6a6', '5-19'], [1, '#d0d0d0', '1-4']];
	var NS = 'http://www.w3.org/2000/svg', drawn = {};
	var svg = document.createElementNS(NS, 'svg');
	svg.setAttribute('viewBox', '0 0 ' + world.width + ' ' + world.height);
	svg.setAttribute('class', 'fw-map');
	svg.setAttribute('role', 'img');
	svg.setAttribute('aria-label', 'World map shaded by number of incidents mentioning each country');
	world.countries.forEach(function (c) {
		var n = counts[c.name] || 0, step = STEPS.filter(function (s) { return n >= s[0]; })[0];
		var label = c.name + ': ' + (n ? n.toLocaleString('en-US') + (n === 1 ? ' incident' : ' incidents') : 'none');
		var p = document.createElementNS(NS, 'path'), t = document.createElementNS(NS, 'title');
		p.setAttribute('d', c.d);
		p.setAttribute('fill', step ? step[1] : '#f1f1f1');
		if (onCountry) onCountry(p, label); else { t.textContent = label; p.append(t); }
		svg.append(p);
		if (n) drawn[c.name] = 1;
	});
	var legend = document.createElement('div');
	legend.className = 'fw-map-legend';
	STEPS.slice().reverse().concat([[0, '#f1f1f1', 'none']]).forEach(function (s) {
		var item = document.createElement('span'), swatch = document.createElement('i');
		swatch.style.background = s[1];
		if (!s[0]) swatch.style.border = '1px solid #d0d0d0';
		item.append(swatch, s[2]);
		legend.append(item);
	});
	box.append(svg, legend);
	return Object.keys(counts).filter(function (k) { return !drawn[k]; });
};
