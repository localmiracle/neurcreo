FROM golang:1.26-bookworm AS build
WORKDIR /src
RUN git clone --depth 1 --branch RELEASE.2025-10-15T17-29-55Z https://github.com/minio/minio.git . \
 && test "$(git rev-parse HEAD)" = 9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a \
 && CGO_ENABLED=0 go build -trimpath -o /out/minio .
FROM debian:bookworm-slim
COPY --from=build /out/minio /usr/local/bin/minio
COPY --from=build /src/LICENSE /usr/share/doc/minio/LICENSE
RUN mkdir /data && chown 65534:65534 /data
USER 65534:65534
ENTRYPOINT ["/usr/local/bin/minio"]
