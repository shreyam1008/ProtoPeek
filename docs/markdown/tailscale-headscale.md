# Add a Headscale account in Tailscale

> Review a Headscale HTTPS control-server URL, complete sign-in with the installed Tailscale client and switch back to your previous saved account.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/tailscale-headscale/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The installed Tailscale client handles login and account switching. ProtoPeek does not administer the Headscale server.

[Headscale](https://headscale.net/stable/) is a self-hosted coordination
server for Tailscale clients. The server manages device enrollment and
network policy. ProtoPeek works through your installed client. See
[Tailscale devices and MagicDNS](https://protopeek.shreyam1008.com.np/tailscale/) for the service
workflow after you join.

Use the installed Tailscale client to join a Headscale network while keeping your existing
account. The separate login flow is available from v0.7.0 onward.
ProtoPeek can start the login and show which account is selected. Your Headscale operator
handles registration and server administration.

## Check which account is active

1. Open **Extensions → Tailscale** and choose **Inspect Tailscale**.
   Use a direct loopback browser connection on the machine running ProtoPeek. If the
   client is missing, start with [Extensions setup](https://protopeek.shreyam1008.com.np/extensions/).
2. Under **Accounts**, note the account and tailnet marked **Current account**.
   For example, if `Work` is active and `Lab` is already saved, choose **Switch to this account**
   for `Lab` and review **Switch account**. You do not need another login.
3. If the account you need is missing, get its HTTPS control-server URL from the operator.
   A peer's address, a dashboard link and a one-time registration link serve different purposes.

Changing the active account can interrupt existing connections. Finish any transfers
that depend on the current tailnet before switching.

## Review a new login

Under **Headscale / custom control server**, enter **Control-server URL**, for example
`https://headscale.lab.test`. Substitute your own server. Omit credentials, query parameters
and fragments. No auth key is needed in this form.

Choose **Review custom login** and compare the displayed target with the operator's URL,
including any non-default port. **Dismiss operation** lets you start over. To proceed,
choose **Add custom control-server account** and complete sign-in with the installed client.
OS authorization stays on that computer.

| What happened | What to do next |
| --- | --- |
| The account list could not be read, or no saved profile is marked current | Check the selected account in Tailscale, then choose **Refresh Tailscale**. An unreadable list is different from a confirmed empty one. |
| The host has no graphical browser | Expand **Finish sign-in on this computer** in the review. Use the displayed command on that host and complete the native registration flow. Keep the private link out of the URL field and support logs. |
| The 30-second login attempt ended before registration finished | Check the native client and refresh the account list before retrying. The client may already have changed state. |

## Verify the change or switch back

Choose **Refresh Tailscale**. Confirm that the intended account is marked current and that
the tailnet and **Devices** list match your expectation. A successful login alone says
nothing about whether a particular application is running.

To return to `Work`, choose **Review switch back to previous account** if offered, or find
`Work` under **Accounts** and choose **Switch to this account**. Confirm **Switch account**
and refresh again. **Log out** expires the active login; it is unnecessary for switching.

The [private peer guide](https://protopeek.shreyam1008.com.np/private-networks/) shows how to prepare a service draft from
a selected device. If you already know the service address, [open a draft from Home](https://protopeek.shreyam1008.com.np/open-a-service/).
