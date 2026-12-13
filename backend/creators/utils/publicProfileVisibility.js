'use strict';

function hasEligiblePublicProfileConnection(isMock, connections) {
  return Array.isArray(connections) && connections.some((connection) => (
    !isMock || Boolean(connection.is_admin_profile)
  ));
}

module.exports = { hasEligiblePublicProfileConnection };
