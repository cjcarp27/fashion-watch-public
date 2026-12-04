// Fills the homepage incident lists from /api/incidents (see web/serve.py).
// A list is any element with data-incidents="featured" or data-incidents="recent".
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
	var yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
	var LISTS = {
		featured: { query: 'sort=outlets&limit=6&from=' + yearAgo, card: smallCard },
		recent: { query: 'sort=newest&limit=6&min_outlets=2', card: collapsibleCard }
	};

	function el(tag, attrs, children) {
		var node = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
		(children || []).forEach(function (c) { if (c) node.append(c); });
		return node;
	}
	function longDate(iso) {
		return new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
	}
	function image(r, size) {
		var placeholder = el('div', { class: 'placeholder-image card-image ' + size, role: 'img', 'aria-label': 'No image' }, ['No image']);
		if (!r.image) return placeholder;
		var img = el('img', { class: 'card-image ' + size, src: r.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
		img.addEventListener('error', function () { img.replaceWith(placeholder); });
		return img;
	}
	function titleLink(r) {
		return el('a', { class: 'text-link text-link--card', href: r.url, target: '_blank', rel: 'noopener' }, [r.title]);
	}
	function categories(r) {
		var list = r.categories.length ? r.categories : ['other_incident'];
		return el('ol', { class: 'incident-card__categories' }, list.map(function (c) {
			return el('li', {}, [el('a', { class: 'text-link category category-' + c, href: 'all-incidents.html?category=' + c }, [CATEGORIES[c] || c])]);
		}));
	}
	function row(label, value) {
		return el('div', { class: 'database-card-table__row table-small' }, [
			el('dt', { class: 'database-card-table__label database-card-table__label--bold' }, [label]),
			el('dd', { class: 'database-card-table__value' }, [value])
		]);
	}
	function details(r) {
		return el('dl', { class: 'database-card-table__incident-details' }, [
			row('First reported', el('time', { datetime: r.first_published }, [longDate(r.first_published)])),
			row('Reported by', r.n_outlets + (r.n_outlets === 1 ? ' outlet' : ' outlets')),
			r.location ? row('Place mentioned', r.location) : null,
			row('Source', r.domain)
		]);
	}
	function smallCard(r) {
		return el('li', { class: 'article-carousel__item' }, [
			el('article', { class: 'incident-card incident-card-small' }, [
				el('div', { class: 'incident-card--inner' }, [
					el('div', { class: 'incident-card__image-wrapper incident-card__image-wrapper--preview' }, [image(r, 'card-image-small')]),
					el('h3', { class: 'card-title card-title-small' }, [titleLink(r)]),
					categories(r),
					details(r)
				])
			])
		]);
	}
	function collapsibleCard(r) {
		var text = el('span', { class: 'incident-card-collapsible__toggle-button-text' }, ['Show More']);
		var button = el('button', { class: 'incident-card-collapsible__toggle-button', 'aria-expanded': 'false' }, [
			text, el('div', { class: 'incident-card-collapsible__toggle-icon' })
		]);
		var card = el('article', { class: 'incident-card incident-card-collapsible closed' }, [
			el('div', { class: 'incident-card--inner' }, [
				el('div', { class: 'incident-card__image-wrapper incident-card__image-wrapper--preview' }, [image(r, 'card-image-collapsible')]),
				el('h3', { class: 'card-title card-title-collapsible' }, [titleLink(r)]),
				el('div', { class: 'incident-card-collapsible__show-more' }, [button]),
				el('div', { class: 'incident-card__image-wrapper incident-card__image-wrapper--expanded' }, [image(r, 'card-image-collapsible')]),
				categories(r),
				details(r)
			])
		]);
		button.addEventListener('click', function () {
			var open = card.classList.toggle('open');
			card.classList.toggle('closed', !open);
			button.setAttribute('aria-expanded', String(open));
			text.textContent = open ? 'Show Less' : 'Show More';
		});
		return el('li', { class: 'article-carousel__item article-carousel__item--latest' }, [card]);
	}

	// The headline numbers under the title: the same snapshot the Metrics page shows
	// (static/headline-numbers.json, written by web/tools/make_metrics.py).
	document.querySelectorAll('[data-tiles]').forEach(function (tiles) {
		fetch('static/headline-numbers.json').then(function (res) { return res.json(); }).then(function (snap) {
			tiles.replaceChildren.apply(tiles, snap.tiles.map(function (t) {
				return el('div', { class: 'fw-tile' }, [el('b', {}, [t[0]]), el('span', {}, [t[1]]), el('small', {}, [t[2]])]);
			}));
		}).catch(function () {});
	});

	// "Browse Incidents by Category": the page lists the categories; this adds the current count to each
	// and puts the largest first.
	document.querySelectorAll('[data-categories]').forEach(function (block) {
		fetch('api/filters').then(function (res) { return res.json(); }).then(function (data) {
			if (!data.categories || !data.categories.length) return;
			block.replaceChildren.apply(block, data.categories.map(function (c) {
				return el('a', { href: 'all-incidents.html?category=' + c.category, class: 'btn btn-secondary categories-block--item' }, [
					el('span', { class: 'category category-' + c.category }, [(CATEGORIES[c.category] || c.category) + ' (' + c.n.toLocaleString('en-US') + ')'])
				]);
			}));
		}).catch(function () {});
	});

	document.querySelectorAll('[data-incidents]').forEach(function (list) {
		var spec = LISTS[list.getAttribute('data-incidents')];
		function status(message) { list.replaceChildren(el('li', { class: 'incidents-status' }, [message])); }
		fetch('api/incidents?' + spec.query)
			.then(function (res) { return res.json(); })
			.then(function (data) {
				if (data.error) return status('Could not load incidents: ' + data.error);
				if (!data.rows.length) return status('No incidents found.');
				list.replaceChildren.apply(list, data.rows.map(spec.card));
				window.dispatchEvent(new Event('resize')); // lets the carousel arrows recalculate
			})
			.catch(function () { status('Incidents load from BigQuery. Start the site with: .venv/bin/python web/serve.py'); });
	});
})();
