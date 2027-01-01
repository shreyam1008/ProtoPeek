# gallery-dl image collections

> Choose between a direct image, page inspection and a gallery-dl collection. Check the saved files and identify incomplete results in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/gallery-dl/)

Overview: [Media and webpages](https://protopeek.shreyam1008.com.np/media-downloads/)

**Stable · v0.13.0.** The helper supports selected sources. Use the publisher’s export option for private collections.

[gallery-dl](https://github.com/mikf/gallery-dl) understands collections on
supported image sites. A gallery can span multiple pages and contain files
whose URLs are missing from the first HTML response.

## Choose the smallest suitable job

For one direct image URL, use a normal download. For a page you own, try
[media inspection](https://protopeek.shreyam1008.com.np/media-downloads/) and check the discovered images.
When you need a supported collection, choose **Save as → Image gallery**.
Review the destination directory and install the helper through **Extensions**
if required. Use `pp extensions status gallery-dl` to check the managed copy.

## Check the resulting folder

A gallery job can produce several files. Compare the saved names and count
with the intended collection before retrying. Preview thumbnails and original
images can be different resources. An empty result can also mean the page
layout is unsupported or the source requires permission.

Stop if the source doesn't authorize access. Use the site's export mechanism
for private collections. Removing the managed helper leaves saved files intact.
