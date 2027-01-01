# kubectl port-forward for Kubernetes Services

> Verify the managed kubectl client, review a Kubernetes port forward and check one pod through a temporary local endpoint in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/kubectl/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Get installs the client. You choose the cluster, context, namespace and lifetime of the forward.

`kubectl` is the command-line client for [Kubernetes](https://kubernetes.io/docs/concepts/overview/).
Port forwarding gives a local process temporary access to a selected workload
through the Kubernetes API. It can help isolate an application issue from an
Ingress or external load balancer issue.

## Check the client and context

**Extensions → kubectl → Get** installs the client on supported hosts. Run
`pp extensions run kubectl version --client` to check it offline. Verify the
cluster context, namespace, permissions and client compatibility separately.
The download supplies no cluster credentials.

## Follow one request

Review the [port-forward example](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_port-forward/)
in the extension. Start a loopback-only forward in your own terminal for a
Service you administer. For a mapping of local `8080` to Service port `80`,
keep the terminal open and use `http://127.0.0.1:8080/` in the HTTP draft.

Set an application path and choose **Send**. A successful reply describes
one selected pod. Another replica can behave differently. If the pod restarts,
the forward may end. Recheck the selected workload before restarting it.
For an RPC service use the forwarded address in [gRPC](https://protopeek.shreyam1008.com.np/grpc-workbench/).
