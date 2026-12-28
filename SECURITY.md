# Security

Please report a vulnerability through GitHub's private vulnerability reporting on this repository, not in an issue.

The engine sends text only to the service the user configured, over HTTPS unless the user allowed HTTP, and to nothing
but the own computer in local-only mode (`translate/providers/httpClient.ts`). API keys live in the host's secret store;
log lines pass `host/logSanitizer.ts`. A way around any of these is a vulnerability.
