---
title: Demo document
tags: [quicklook, markdown]
---

# Markdown Demo

A paragraph with **bold**, *italic*, ~~strike~~, `inline code`, and a [link](https://example.com).
Autolink: https://example.com/auto. Footnote reference[^1].

![Local logo](img/logo.svg)

## Lists

- [x] Done task
- [ ] Open task
  - nested item
- Plain item

1. First
2. Second

> [!NOTE]
> A GitHub style alert.

> A regular quote.

## Code

```python
def hello(name):
    return f"Hello {name}"  # greeting
```

```json
{"a": [1, 2, 3], "b": null}
```

## Table

| Left | Center | Right |
|:-----|:------:|------:|
| a    |   b    |     c |
| `x`  | **y**  |     z |

<details><summary>HTML details</summary>

Hidden *content*.

</details>

---

[^1]: The footnote text.
