# rcp-proto

Protobuf-based reCAPTCHA API3 flow:

```text
MRI request  →  MRI response  →  MOA request  →  MOA response
                                                       ↓
                          MRR request  ←  same MRI token + field-8 telemetry
                                                       ↓
                                          MRR response → result token
```

1. MRI starts the session.
2. MOA uses the MRI token with the session data.
3. MRR sends the action and telemetry, then returns the result token.

It's based on the iOS client format. Telemetry must belong to the same session as the MRI token.