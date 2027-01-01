# doggo and DNS record types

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

In [DNS records](../dns-lookup.md), specify the same resolver and record
type. Compare address sets. Reordering addresses by itself needn't indicate
a change to the deployment.

## When only one family works

A successful A lookup can coexist with an empty AAAA answer. If both families
have addresses, use **IPv4 / IPv6 reachability** in [Diagnostics](../network-diagnostics.md)
for the expected service port. A timeout talking to the resolver leaves the
DNS question unanswered. Keep private names on your approved resolver.
