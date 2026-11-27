=====================
Rich Quick Look Demo
=====================

:Author: Jane Doe
:Version: 1.2.0
:Date: 2026-11-27

.. contents:: Table of contents
   :depth: 2

Introduction
============

This is a paragraph with *emphasis*, **strong text**, ``inline literal``,
a `named link <https://www.example.com>`_, a reference to Target_, a bare URL
https://docs.python.org/3/, an email jane@example.com, and a |logo| substitution.
Roles work too: :ref:`introduction`, :func:`os.path.join`, :kbd:`Ctrl+C`,
H\ :sub:`2`\ O and E = mc\ :sup:`2`. Footnote [1]_ and auto-numbered [#]_ and citation [CIT2002]_.

.. _Target: https://example.org/target

.. |logo| image:: img/logo.svg
   :height: 24px

Lists
-----

* Bullet one
* Bullet two with continuation
  on a second line

  * Nested bullet
  * Another nested

    1. Deep ordered
    2. Deep ordered two

#. Auto numbered
#. Auto numbered two

3. Starting at three
4. Four

a. Letter list
b. Second letter

Term
    Definition of the term, with *markup*.

Other term : classifier
    Another definition.

    With two paragraphs.

:Field name: Field body
:Another: more

-a            Option a
--long=FILE   Long option with an argument
-v, --verbose  Be verbose

Code
----

A literal block follows::

    def hello(name):
        """Say hi."""
        print(f"Hello {name}")   # comment
        return 42

.. code-block:: python
   :caption: example.py

   import os
   class Foo(Base):
       @property
       def bar(self):
           return [1, 2.5, None, True, 'x']

.. code:: json

   {"name": "quick", "list": [1, 2, 3], "ok": true}

>>> print(1 + 1)
2

| Line blocks keep
|     their indentation
| and breaks

Tables
------

+----------+----------+----------+
| Header 1 | Header 2 | Header 3 |
+==========+==========+==========+
| a        | b        | c        |
+----------+----------+----------+
| spans two columns   | *d*      |
+----------+----------+----------+
| rowspan  | - list   | cell     |
|          | - items  |          |
+          +----------+----------+
|          | x        | y        |
+----------+----------+----------+

=====  =====  =======
A      B      A and B
=====  =====  =======
False  False  False
True   False  False
True   True   True
=====  =====  =======

.. csv-table:: A CSV table
   :header: "Name", "Value"

   "alpha", 1
   "beta, with comma", 2

.. list-table:: A list table
   :header-rows: 1

   * - Col 1
     - Col 2
   * - one
     - two

Admonitions & directives
------------------------

.. note::

   This is a note with ``code``.

.. warning:: Inline warning text
   continues here.

.. admonition:: Custom title

   Body of a custom admonition.

.. versionadded:: 2.0
   Added the thing.

.. figure:: img/logo.svg
   :width: 200px
   :align: center

   A figure caption.

.. image:: img/logo.svg
   :alt: logo image
   :target: https://example.com

.. _introduction-label:

Quotes
------

    A block quote with some text.

    -- Someone Famous

----

Footnotes
---------

.. [1] First footnote.
.. [#] Auto footnote.
.. [CIT2002] A citation.

.. This is a comment and should not appear.

.. py:function:: foo(a, b=1)

   Does foo things.

.. rubric:: A rubric

Final paragraph with an anonymous link `Python`__ and the end.

__ https://python.org
