# doggo and DNS record types

> Compare A and AAAA answers from a local resolver with doggo and ProtoPeek. Separate an empty IPv6 answer from a service connectivity failure.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/doggo/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** The example needs a test resolver you control. DNS answers and connection results are independent observations.

[doggo](https://github.com/mr-karan/doggo) is a terminal DNS client. A name
can resolve to an IPv4 address, an IPv6 address or an alias. A browser may
prefer a different address from the first one in a printed answer.

## Compare the same question

Choose **Extensions → doggo → Get**. In a lab with an existing local DNS
server, use its address and a name it serves. For example:

```sh
pp extensions run doggo api.test A @127.0.0.1
pp extensions run doggo api.test AAAA @127.0.0.1
```

In [DNS records](https://protopeek.shreyam1008.com.np/dns-lookup/), specify the same resolver and record
type. Compare address sets. Reordering addresses by itself needn't indicate
a change to the deployment.

## When only one family works

A successful A lookup can coexist with an empty AAAA answer. If both families
have addresses, use **IPv4 / IPv6 reachability** in [Diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)
for the expected service port. A timeout talking to the resolver leaves the
DNS question unanswered. Keep private names on your approved resolver.
