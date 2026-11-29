import { readFileSync } from "node:fs";
import type {
  Reporter,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from "@playwright/test/reporter";

/** Must run before terminal/HTML reporters so they receive sanitized diagnostics. */
export default class SecretRedactionReporter implements Reporter {
  private readonly secrets = [
    ...new Set(
      Object.entries(process.env)
        .filter(
          ([key, value]) =>
            /(?:PASSWORD|(?:^|_)TOKEN|SECRET|API_KEY)$/i.test(key) &&
            Boolean(value),
        )
        .flatMap(([, value]) =>
          value
            ? [
                value,
                JSON.stringify(value).slice(1, -1),
                encodeURIComponent(value),
              ]
            : [],
        ),
    ),
  ].sort((left, right) => right.length - left.length);

  private text(value: string): string {
    let safe = value;
    for (const secret of this.secrets)
      safe = safe.split(secret).join("[REDACTED]");
    // Redact whole JWTs before opaque invites so an HMAC signature cannot mask JWT matching.
    return safe
      .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
      .replace(
        /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
        "[REDACTED JWT]",
      )
      .replace(
        /(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{43}(?![A-Za-z0-9_-])/g,
        "[REDACTED INVITE]",
      )
      .replace(
        /((?:^|\n)\s*(?:-\s*)?(?:authorization|cookie|set-cookie)\s*:)[^\r\n]*/gi,
        "$1 [REDACTED]",
      );
  }

  private error(error: TestError | undefined): void {
    if (!error) return;
    for (const key of ["message", "stack", "snippet", "value"] as const) {
      const value = error[key];
      if (typeof value === "string") error[key] = this.text(value);
    }
    this.error(error.cause);
  }

  private step(step: TestStep): void {
    // Playwright includes fill arguments in step titles, including password input values.
    step.title = /^Fill\b/i.test(step.title)
      ? "Fill form field (value omitted)"
      : this.text(step.title);
    if (step.subtitle) step.subtitle = this.text(step.subtitle);
    this.error(step.error);
    for (const child of step.steps) this.step(child);
  }

  onTestEnd(_test: TestCase, result: TestResult): void {
    for (const step of result.steps) this.step(step);
    for (const error of result.errors) this.error(error);
    this.error(result.error);
    for (const attachment of result.attachments) {
      if (!/^(text\/|application\/(?:json|xml))/i.test(attachment.contentType))
        continue;
      try {
        const content =
          attachment.body ??
          (attachment.path ? readFileSync(attachment.path) : undefined);
        if (content)
          attachment.body = Buffer.from(this.text(content.toString("utf8")));
      } catch {
        attachment.body = Buffer.from(
          "Text attachment unavailable; raw content omitted.",
        );
      }
      delete attachment.path;
    }
    result.stdout = result.stdout.map((chunk) => this.text(chunk.toString()));
    result.stderr = result.stderr.map((chunk) => this.text(chunk.toString()));
  }

  onError(error: TestError): void {
    this.error(error);
  }

  printsToStdio(): boolean {
    return false;
  }
}
