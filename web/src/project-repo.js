// The repository that Platform names for a project: "owner/name" in this form only, '' for everything else (docs/adr/0028).
export const repoOf = (v) => (typeof v === 'string' && /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(v) && !/\/\.{1,2}$/.test(v) ? v : '');
