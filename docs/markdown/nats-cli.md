# NATS CLI subjects and subscriptions

> Use the managed NATS CLI with a disposable local server. Subscribe to one subject, publish a test message and check what a late subscriber misses.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/nats-cli/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Get installs the NATS client only. Use an isolated test account for messages and subscriptions.

[NATS](https://docs.nats.io/) passes messages between applications using named
subjects. A publisher sends to a subject and active subscribers receive a
copy. Core NATS subscriptions normally see messages only while connected.

## Run a private example

Choose **Extensions → NATS CLI → Get**. This installs a [client](https://github.com/nats-io/natscli).
Use your own disposable local server. In one terminal, subscribe to a test
subject that has no production consumers:

```sh
pp extensions run nats --server nats://127.0.0.1:4222 sub demo.tea
```

After it connects, use a second terminal to publish `ready`:

```sh
pp extensions run nats --server nats://127.0.0.1:4222 pub demo.tea ready
```

## Read the result

Look for `ready` in the first terminal. Stop the subscription with Ctrl+C.
If it stays silent, check the exact subject, account and order of operations.
[Connection diagnostics](https://protopeek.shreyam1008.com.np/connection-check/) can verify that a listener
answers. Use the CLI for the subscription itself. Durable replay requires
separate server and stream configuration.
