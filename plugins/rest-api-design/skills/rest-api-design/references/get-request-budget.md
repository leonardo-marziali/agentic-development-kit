# GET request budget (R6)

How to size the filters of a `GET` so that the worst-case request stays
under the common 8192-byte limit.

## Where the limit bites

Common defaults that reject a large request line or header section:

- nginx: `large_client_header_buffers` is 8 KB per line, so the request
  line, including the query string, must fit in 8 KB.
- Apache httpd: `LimitRequestLine` is 8190 bytes.
- Tomcat: `maxHttpHeaderSize` is 8 KB, and covers the request line **and**
  all headers together.
- Load balancers, API gateways and CDNs have their own limits, sometimes
  lower. Check the ones on your path.

Because some servers count the headers too, reserve room for them.
`Authorization` with a JWT is often 1–2 KB, and cookies, tracing and
forwarding headers add more. Measure your real headers. Without data,
reserve **2048 bytes**.

## The formula

The worst-case request line is:

```text
len(method) + 1                      "GET "
+ len(path)                          "/v1/orders"  (base path included)
+ 1                                  "?"
+ Σ cost(parameter)
+ 9                                  " HTTP/1.1"
```

It must satisfy `request line + header reserve ≤ 8192`.

The cost of each query parameter, with its `&` separator, is:

- **Scalar:** `len(name) + 1 + maxEncoded(value) + 1`.
- **Array, exploded** (`status=a&status=b`, the OpenAPI `form` default):
  `maxItems × (len(name) + 1 + maxEncoded(item) + 1)`.
- **Array, comma-separated** (`status=a,b`, `explode: false`):
  `len(name) + 1 + maxItems × (maxEncoded(item) + 3) + 1`. The comma may be
  percent-encoded as `%2C`, so count 3 bytes for it.

`maxEncoded(value)` is the longest the value can be **after
percent-encoding**:

| Value                                     | Encoded bytes     |
| ----------------------------------------- | ----------------- |
| UUID                                      | 36                |
| Integer (`int64`)                         | 20                |
| `date` (`2026-12-15`)                     | 10                |
| `date-time`, UTC (`2026-12-15T10:30:00Z`) | 24: `:` is `%3A`  |
| Enum                                      | its longest value |
| ASCII text with reserved chars            | `maxLength × 3`   |
| Any Unicode text                          | `maxLength × 12`  |
| Opaque base64url cursor                   | `maxLength`       |

With fractional seconds and an offset (`…00.123+01:00`), a `date-time`
costs 35 bytes.

Unicode text costs 12 bytes a character: up to 4 UTF-8 bytes, each
encoded as `%XX`. Free text is expensive: a 100-character search box can
cost 1.2 KB.

## Worked example

`GET /v1/orders` with these parameters:

| Parameter     | Kind                       | Worst-case cost         |
| ------------- | -------------------------- | ----------------------- |
| request line  | `GET /v1/orders? HTTP/1.1` | 4 + 10 + 1 + 9 = 24     |
| `cursor`      | base64url, max 200         | 7 + 200 + 1 = 208       |
| `limit`       | integer ≤ 100              | 6 + 3 + 1 = 10          |
| `sort`        | enum, longest `-createdAt` | 5 + 10 + 1 = 16         |
| `q`           | free text, max 100         | 2 + 1200 + 1 = 1203     |
| `createdFrom` | `date-time`                | 12 + 24 + 1 = 37        |
| `createdTo`   | `date-time`                | 10 + 24 + 1 = 35        |
| `status`      | enum array, 6 values ≤ 9   | 6 × (7 + 9 + 1) = 102   |
| `customerId`  | UUID array, n items        | n × (11 + 36 + 1) = 48n |

The fixed part totals 1635 bytes. With a 2048-byte header reserve:

```text
8192 − 2048 − 1635 = 4509 bytes left for customerId
4509 / 48 = 93.9  →  customerId maxItems: 90
```

Round down to a number you can explain. Then:

- document `maxItems: 90` on `customerId` and `maxLength: 100` on `q`;
- enforce both limits, with a `400` that names the parameter (R7);
- re-run the sum whenever a filter is added, because every new filter
  takes from the same budget.

If 90 customer ids isn't enough for real callers, the filter is the
problem. Offer `customerGroupId`, or a saved selection the `GET` refers to
by id. Don't move the search to a `POST` body (R6).
