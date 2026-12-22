# Stitch screen export manifest

This manifest identifies the confirmed Stitch-generated screen assets. A connected Codex Cloud agent can download each file through the Stitch MCP `download_file` capability using the resource name below.

| Screen              | Device  | Screenshot resource                                                                       | Status                                                                                                  |
| ------------------- | ------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Public landing page | Desktop | `projects/14455803897966047579/files/49d26246d2b34d0bb7bfacaa193642d1`                    | Generated and exportable. HTML: `projects/14455803897966047579/files/be85b15d0da5413498c24286db313c20`. |
| Dashboard           | Desktop | Project thumbnail: `projects/14455803897966047579/files/10185bb4569949cc81c1db49568084f6` | Generated reference; retrieve from Stitch before implementation.                                        |
| Memories archive    | Desktop | `projects/14455803897966047579/files/25c80f52c70440f7aadf58b57ea3c012`                    | Generated and exportable.                                                                               |
| Journal             | Desktop | `projects/14455803897966047579/files/2f186e4d8cfb415caebe9aad318973df`                    | Generated and exportable.                                                                               |
| Ask Momentra    | Desktop | `projects/14455803897966047579/files/5a5754bdb0d24b7c9b986207a4d3020e`                    | Generated and exportable.                                                                               |

## Retrieval procedure

1. Connect Codex Cloud to the same authenticated Google Stitch account.
2. Open `projects/14455803897966047579` and verify the `Momentra Core` design system.
3. Retrieve a resource named above using the Stitch download operation.
4. Save its PNG and, when available, its generated HTML under `docs/design/screens/<screen>/` using the naming convention `<screen>-desktop.png` and `<screen>-desktop.html`.
5. Update this manifest only after verifying the file exists in the repository.

The access-controlled Stitch resource name is durable handoff metadata; a temporary download URL is not. The listed screen exports are reference designs, not production-ready frontend code.
