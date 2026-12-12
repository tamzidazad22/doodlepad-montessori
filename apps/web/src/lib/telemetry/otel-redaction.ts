// Strips query strings and emails from URL attributes before spans are exported. Listed first in
// the span processors so it runs in onEnding, while the span can still be changed.
import type { ReadableSpan, Span, SpanProcessor } from '@opentelemetry/sdk-trace-base'
import { spanAttributeRedactions } from './scrub'

export class UrlRedactingSpanProcessor implements SpanProcessor {
  onStart(): void {}

  onEnding(span: Span): void {
    try {
      const updates = spanAttributeRedactions(span.attributes)
      if (Object.keys(updates).length) span.setAttributes(updates)
    } catch {
      // Never break a request because of telemetry.
    }
  }

  onEnd(_span: ReadableSpan): void {
    void _span
  }

  forceFlush(): Promise<void> {
    return Promise.resolve()
  }

  shutdown(): Promise<void> {
    return Promise.resolve()
  }
}
