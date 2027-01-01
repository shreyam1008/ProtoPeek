# xh for repeatable HTTP requests

[xh](https://github.com/ducaale/xh) builds HTTP requests from shell arguments.
Its offline view is useful when you want to inspect the method, content type
and serialized body before contacting a service.

## Preview a request

Install **xh** from **Extensions**. Run this example without credentials:

```sh
pp extensions run xh --ignore-stdin --offline POST http://127.0.0.1:8080/orders item=tea count:=2
```

Read the JSON body. `item=tea` passes a string and `count:=2` passes a
number. `--ignore-stdin` keeps a pipe or agent's input stream from being
interpreted as a second body. Quoting the number in JSON can change how an API
validates the order.

## Compare the editor draft

In [Inspect → HTTP](../http-workbench.md) select POST, enter the local URL,
choose a JSON body and copy just the object. Check `Content-Type` and review
the destination before sending to your own fixture. A POST can create a record.
If the result differs between clients, compare redirects and defaults such as
`Accept`. The [cURL importer](../curl-import.md) accepts cURL syntax; an xh
command uses a different grammar.
