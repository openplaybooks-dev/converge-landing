import ia from './docs-ia.json' with { type: 'json' };

function pageToItem(page) {
  const slug = page.slug.replace(/^docs\//, '');
  return { label: page.title, link: '/docs/' + slug };
}

function groupExpandedToItems(group) {
  return group.pages.map(p => pageToItem(p));
}

// Convert _ia.json (with `kind: "page"` and `kind: "group"` expanded by sync-docs)
// into Starlight's sidebar config shape.
export function buildSidebar() {
  return ia.groups.map(group => ({
    label: group.label,
    items: group.pages.flatMap(entry => {
      if (entry.kind === 'page') return [pageToItem(entry)];
      if (entry.kind === 'group') {
        return [{ label: entry.label, items: groupExpandedToItems(entry) }];
      }
      return [];
    }),
  }));
}
