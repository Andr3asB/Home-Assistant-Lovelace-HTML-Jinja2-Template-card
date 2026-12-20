# Lovelace HTML Jinja2 Template card (morph)

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-orange.svg)](https://github.com/hacs/integration)
[![Community Forum (original card)](https://img.shields.io/badge/community-forum%20(original)-brightgreen.svg?style=popout)](https://community.home-assistant.io/t/html-jinja2-template-card/134550)

## Fork changes

This is a fork of [PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card](https://github.com/PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card) (MIT), made for large, animated live diagrams (heating, ventilation) where many entities change every second. It is a drop-in replacement: the element name stays `custom:html-template-card` and every configuration option of the original keeps working.

What is different in 1.1.0:

* **One subscription per card.** The original opened a new `render_template` subscription on every relevant state change and never closed the old ones, so the load grew until the dashboard hung. This fork keeps exactly one subscription per card, closes it when the card leaves the page and opens it again when the card comes back. Home Assistant tracks the entities used in the template on the server side.
* **DOM morphing instead of replacing.** New HTML is compared with the existing DOM; only changed text and attributes are written, missing nodes are added, and surplus nodes are removed. Unchanged elements stay in place, so CSS animations and transitions keep running. Elements with an `id` are recognised even when they move. Identical HTML does not touch the DOM at all.
* **More-info on click.** A click on an element with `data-entity="<entity_id>"` (or on any of its children) opens the more-info dialog of that entity, just like the standard cards.
* **Navigation on click.** A click on an element with `data-navigate="/lovelace/heating"` switches to that dashboard view. Only paths inside Home Assistant (starting with `/`) are accepted. The innermost element with `data-entity` or `data-navigate` wins; on the same element `data-entity` wins.
* **Template variables.** `{{ user }}` is the name of the logged-in user, `{{ config }}` is the card configuration, so you can pass your own keys (e.g. `room: Bath` → `{{ config.room }}`).
* **Sections view and card picker.** The card takes the full width in sections views by default (override with `grid_options`) and appears in the *Add card* dialog.
* **Error message.** If the template cannot be rendered (e.g. a syntax error), the card shows the error in `var(--error-color)` instead of staying empty.
* **Version banner** in the browser console.
* `always_update` and `entities` are still accepted but have no effect any more: they are no longer needed, because the server-side subscription follows every entity used in the template.

As in the original, `<script>` tags in the template are not executed.

The ideas for the `user`/`config` template variables and the *Add card* entry come from the forks by [pacso](https://github.com/pacso/Home-Assistant-Lovelace-HTML-Jinja2-Template-card) and [trooperthorn](https://github.com/trooperthorn/ha_card_HTML-Jinja2-Template); the code here is written from scratch.

### Example: animated pipe with more-info

Give elements that should keep animating a stable structure (or an `id`) and only change classes, attributes or text from the template:

```yaml
type: custom:html-template-card
ignore_line_breaks: true
content: |
  <style>
    .pipe { stroke: #888; stroke-width: 6; fill: none; stroke-dasharray: 12 8; }
    .pipe.on { stroke: #e53935; animation: flow 1s linear infinite; }
    @keyframes flow { to { stroke-dashoffset: -20; } }
    [data-entity] { cursor: pointer; }
  </style>
  <svg viewBox="0 0 200 60" width="100%">
    <path id="supply" class="pipe {{ 'on' if is_state('binary_sensor.heat_pump_running', 'on') }}" d="M10 30 H190"/>
  </svg>
  <div data-entity="sensor.supply_temperature">
    Supply: <b>{{ states('sensor.supply_temperature') }} °C</b>
  </div>
```

The pipe keeps flowing while the temperature updates, and a click on the temperature opens its history.

## About the card

This card displays provided Jinja2 template as an HTML content of a card. It uses exactly the same engine as Home Assistant in *Developer tools*.

## Configuration options

| Key | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `title` | `string` | `false` | - | Title of a card |
| `content` | `string` | `true` | - | Content of a card |
| `ignore_line_breaks` | `boolean` | `false` | `false` | Disables changing line breaks to `</br>` tags |
| `do_not_parse` | `boolean` | `false` | `false` | Disables template parsing |
| `always_update` | `boolean` | `false` | `false` | Accepted for compatibility, no effect (see *Fork changes*) |
| `picture_elements_mode` | `boolean` | `false` | `false` | Enables picture-elements mode |
| `entities` | `list` | `false` | `[]` | Accepted for compatibility, no effect (see *Fork changes*) |

### Templates

 * Entity state, example: `{{ states('sun.sun') }}`
 * Entity attribute, example: `{{ state_attr('sun.sun', 'elevation') }]`
 * Detailed documentation: [*Templating*](https://www.home-assistant.io/docs/configuration/templating/)
 
## Example usage

![Example](https://github.com/PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card/raw/master/example.gif)


```yaml
views:
- name: Example
  cards:
    - type: custom:html-template-card
      title: 'HTML Template card'
      ignore_line_breaks: true
      content: |
        Sun state: <b>{{ states('sun.sun') }}</b>, elevation: {{ state_attr('sun.sun','elevation') }}</br>
        <b>Hello</b> there!<p>General <u>Kenobi!</u></p>
        <img src="https://i.redd.it/ltxppihy4cyy.jpg" width="70%"/></br>
        <ha-icon icon="mdi:speaker"></ha-icon> Volume: {{ states('input_number.system_volume') }}%</br>
        <center><img src="https://vignette.wikia.nocookie.net/starwars/images/f/fa/Modal_Nodes_02.jpg" width="{{ states('input_number.system_volume') }}%"/></center>
```

## Installation via HACS (custom repository)
1. In HACS open the menu (⋮) → *Custom repositories*.
2. Add `https://github.com/Andr3asB/Home-Assistant-Lovelace-HTML-Jinja2-Template-card` with type *Dashboard*.
3. Install *HTML Jinja2 Template card (morph)*. If the original card is installed, remove it first: both use the element name `html-template-card`.

## Manual Installation
1. Download [*html-template-card.js*](https://github.com/Andr3asB/Home-Assistant-Lovelace-HTML-Jinja2-Template-card/raw/master/dist/html-template-card.js) to `/www/custom_lovelace/html_template_card` directory:
    ```bash
    mkdir -p www/custom_lovelace/html_template_card
    cd www/custom_lovelace/html_template_card/
    wget https://github.com/Andr3asB/Home-Assistant-Lovelace-HTML-Jinja2-Template-card/raw/master/dist/html-template-card.js
    ```
2. Add card to resources in `ui-lovelace.yaml` or in raw editor if you are using frontend UI editor:
    ```yaml
    resources:
      - url: /local/custom_lovelace/html_template_card/html-template-card.js
        type: module
    ```

## Hints
* To use mdi icon follow example: `<ha-icon icon="mdi:weather-sunny"></ha-icon>`.
* If content does not contain any template use flag `do_not_parse: true` to increase performance.
* `entities` and `always_update` are not needed any more: Home Assistant refreshes the card whenever an entity used in the template changes, including entities reached through loops.
* Add `data-entity="<entity_id>"` to an element to open the more-info dialog on click, or `data-navigate="/lovelace/<view>"` to switch views.
* To check if your content is correct without changing configuration use *Developer tools*.
* To use this card as an element of picture-elements card use `picture_elements_mode` parameter.


<!-- piotrmachowski_support_links_start -->

## Support the original author

This fork is based on the work of Piotr Machowski. If you want to support him with a donation, you can use one of the following platforms:

<table>
  <tr>
    <th>Platform</th>
    <th>Payment methods</th>
    <th>Link</th>
    <th>Comment</th>
  </tr>
  <tr>
    <td>Ko-fi</td>
    <td>
      <li>PayPal</li>
      <li>Credit card</li>
    </td>
    <td>
      <a href='https://ko-fi.com/piotrmachowski' target='_blank'><img height='35px' src='https://storage.ko-fi.com/cdn/kofi6.png?v=6' border='0' alt='Buy Me a Coffee at ko-fi.com' />
    </td>
    <td>
      <li>No fees</li>
      <li>Single or monthly payment</li>
    </td>
  </tr>
  <tr>
    <td>buycoffee.to</td>
    <td>
      <li>BLIK</li>
      <li>Bank transfer</li>
    </td>
    <td>
      <a href="https://buycoffee.to/piotrmachowski" target="_blank"><img src="https://buycoffee.to/btn/buycoffeeto-btn-primary.svg" height="35px" alt="Postaw mi kawę na buycoffee.to"></a>
    </td>
    <td></td>
  </tr>
  <tr>
    <td>PayPal</td>
    <td>
      <li>PayPal</li>
    </td>
    <td>
      <a href="https://paypal.me/PiMachowski" target="_blank"><img src="https://www.paypalobjects.com/webstatic/mktg/logo/pp_cc_mark_37x23.jpg" border="0" alt="PayPal Logo" height="35px" style="height: auto !important;width: auto !important;"></a>
    </td>
    <td>
      <li>No fees</li>
    </td>
  </tr>
  <tr>
    <td>Revolut</td>
    <td>
      <li>Revolut</li>
      <li>Credit Card</li>
    </td>
    <td>
      <a href="https://revolut.me/314ma" target="_blank"><img src="https://assets.revolut.com/assets/favicons/favicon-32x32.png" height="32px" alt="Revolut"></a>
    </td>
    <td>
      <li>No fees</li>
    </td>
  </tr>
</table>

### Powered by
[![PyCharm logo.](https://resources.jetbrains.com/storage/products/company/brand/logos/jetbrains.svg)](https://jb.gg/OpenSourceSupport)


[ko_fi_shield]: https://img.shields.io/static/v1.svg?label=%20&message=Ko-Fi&color=F16061&logo=ko-fi&logoColor=white

[ko_fi]: https://ko-fi.com/piotrmachowski

[buycoffee_to_shield]: https://shields.io/badge/buycoffee.to-white?style=flat&labelColor=white&logo=data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAABhmlDQ1BJQ0MgcHJvZmlsZQAAKJF9kT1Iw1AUhU9TpaIVh1YQcchQnayIijhKFYtgobQVWnUweemP0KQhSXFxFFwLDv4sVh1cnHV1cBUEwR8QVxcnRRcp8b6k0CLGC4/3cd49h/fuA4R6malmxzigapaRisfEbG5FDLzChxB6MIZ+iZl6Ir2QgWd93VM31V2UZ3n3/Vm9St5kgE8knmW6YRGvE09vWjrnfeIwK0kK8TnxqEEXJH7kuuzyG+eiwwLPDBuZ1BxxmFgstrHcxqxkqMRTxBFF1ShfyLqscN7irJarrHlP/sJgXltOc53WEOJYRAJJiJBRxQbKsBClXSPFRIrOYx7+QcefJJdMrg0wcsyjAhWS4wf/g9+zNQuTE25SMAZ0vtj2xzAQ2AUaNdv+PrbtxgngfwautJa/UgdmPkmvtbTIEdC3DVxctzR5D7jcAQaedMmQHMlPSygUgPcz+qYcELoFulfduTXPcfoAZGhWSzfAwSEwUqTsNY93d7XP7d+e5vx+AIahcq//o+yoAAAABmJLR0QA/wD/AP+gvaeTAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH5wETCy4vFNqLzwAAAVpJREFUOMvd0rFLVXEYxvHPOedKJnKJhrDLuUFREULE7YDCMYj+AydpsCWiaKu29hZxiP4Al4aWwC1EdFI4Q3hqEmkIBI8ZChWXKNLLvS0/Qcza84V3enm/7/s878t/HxGkeTaIGziP+EB918nawu7Dq1d0e1+2J2bepnk2jFEUVVF+qKV51o9neBCaugfge70keoxxUbSWjrQ+4SUyzKZ5NlnDZdzGG7w4DIh+dtZEFntDA98l8S0MYwctNGrYz9WqKJePFLq80g5Sr+EHlnATp+NA+4qLaZ7FfzMrzbMBjGEdq8GrJMZnvAvFC/8wfAwjWMQ8XmMzaW9sdevNRgd3MFhvNpbaG1u/Dk2/hOc4gadVUa7Um425qii/7Z+xH9O4jwW8Cqv24Tru4hyeVEU588cfBMgpPMI9nMFe0BkFzVOYrYqycyQgQJLwTC2cDZCPeF8V5Y7jGb8BUpRicy7OU5MAAAAASUVORK5CYII=

[buycoffee_to]: https://buycoffee.to/piotrmachowski

[buy_me_a_coffee_shield]: https://img.shields.io/static/v1.svg?label=%20&message=Buy%20me%20a%20coffee&color=6f4e37&logo=buy%20me%20a%20coffee&logoColor=white

[buy_me_a_coffee]: https://www.buymeacoffee.com/PiotrMachowski

[paypal_me_shield]: https://img.shields.io/static/v1.svg?label=%20&message=PayPal.Me&logo=paypal

[paypal_me]: https://paypal.me/PiMachowski

[revolut_me_shield]: https://img.shields.io/static/v1.svg?label=%20&message=Revolut&logo=revolut

[revolut_me]: https://revolut.me/314ma
<!-- piotrmachowski_support_links_end -->