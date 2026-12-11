# Use an official Node.js runtime as a parent image
ARG BASE_IMAGE="node:24-slim"
FROM ${BASE_IMAGE}
LABEL author="Ipsita Sahoo"

# Set the working directory inside the container
WORKDIR /usr/app

# Install exactly what bun.lock pins. Copying package.json alone let every deploy take the newest
# matching release, and one (acorn 8.19.1, 11 Dec) broke the build; a lockfile out of step with
# package.json now fails here instead of installing something nobody tested.
COPY package.json bun.lock ./

RUN npm install -g bun

# Install dependencies
RUN bun install --frozen-lockfile

# Copy the rest of your application's source code to the working directory
COPY . .

# Feeds kit.version.name (see svelte.config.js), shown in the footer. `.git` is copied in, so the
# config can read the commit timestamp; GIT_SHA remains a stable last-resort fallback for per-deploy
# version detection if git is ever unavailable.
ARG GIT_SHA
ENV GIT_SHA=${GIT_SHA}

# Build. BUILD_TIME is computed ONCE here and exported into the single build process, so both the
# client and server passes read the identical `yyyy-mm-dd hh:mm:ss` value — a per-pass `new Date()`
# would desync the `__sveltekit_<hash>` global and break every page in prod (see svelte.config.js).
RUN BUILD_TIME="$(date -u +'%Y-%m-%d %H:%M:%S')" bun run build

# Expose the port that your application runs on
# EXPOSE 3000

# Define environment variables
ENV NODE_ENV=production
# A shopper's design is uploaded through this server, and its print file can be up to the engine's
# 15 MB; adapter-node refuses a body over 512 KB unless told otherwise.
ENV BODY_SIZE_LIMIT=16M

# Start the application
CMD ["bun", "start"]