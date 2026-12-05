FROM rust:1-slim AS build
WORKDIR /src
COPY server ./server
RUN cd server && cargo build --release

FROM debian:stable-slim
WORKDIR /app
COPY --from=build /src/server/target/release/echora-server /usr/local/bin/echora-server
COPY client ./client
COPY site ./site
ENV PORT=7300 ECHORA_DB=/data/echora.db ECHORA_UPLOADS=/data/uploads ECHORA_CLIENT=/app/client ECHORA_SITE=/app/site
VOLUME /data
EXPOSE 7300
CMD ["echora-server"]
