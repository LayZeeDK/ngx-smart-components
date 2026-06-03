ARG PLAYWRIGHT_VERSION
ARG NODE_VERSION

# TODO(I3): Pin to immutable digest before merging to production.
# Resolve via: docker pull ubuntu:24.04 && docker images --digests | rg ubuntu
# Then replace this line with: FROM ubuntu:24.04@sha256:<resolved-digest> AS base
# Update the digest periodically for security patches.
FROM ubuntu:24.04 AS base

ARG NODE_VERSION

# Install Node.js via NodeSource GPG
RUN apt-get update && apt-get install -y --no-install-recommends \
  ca-certificates \
  curl \
  gnupg \
  && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
  | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg \
  && echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_VERSION}.x nodistro main" \
  > /etc/apt/sources.list.d/nodesource.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends nodejs \
  && rm -rf /var/lib/apt/lists/*

# Install xvfb for headed browser support on headless Linux runners
RUN apt-get update && apt-get install -y --no-install-recommends xvfb && rm -rf /var/lib/apt/lists/*

ARG PLAYWRIGHT_VERSION

# Install Playwright Chromium dependencies
RUN npx --yes playwright@${PLAYWRIGHT_VERSION} install-deps chromium

# Create non-root user (UID 1001) to run Playwright processes
RUN groupadd --gid 1001 pwuser && useradd --uid 1001 --gid 1001 --create-home pwuser

FROM base AS chrome-beta

ARG PLAYWRIGHT_VERSION

# Install Chrome Beta channel
RUN npx --yes playwright@${PLAYWRIGHT_VERSION} install chrome-beta

USER pwuser
