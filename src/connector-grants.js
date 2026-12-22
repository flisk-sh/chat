// Sealed grants that login.flisk.si once handed to chat for an outside service. Chat saves no new ones: connectors.flisk.si keeps
// them now (flisk-sh/connectors ADR 0142, step 3). The rows that are left go at sign-out here, with "Delete my data" (forget.js),
// and a year after their last save (cleanExpired).
export const forgetAllConnectorGrants = (env, login) => Promise.resolve(env.DB?.prepare('DELETE FROM connector_grants WHERE login = ?').bind(login).run()).catch(() => {});
