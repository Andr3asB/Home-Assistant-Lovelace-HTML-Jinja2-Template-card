This card displays provided Jinja2 template as an HTML content of a card. It uses exactly the same engine as Home Assistant in *Developer tools*.

**Fork** of [PiotrMachowski's card](https://github.com/PiotrMachowski/Home-Assistant-Lovelace-HTML-Jinja2-Template-card), built for large animated live diagrams:
* one `render_template` subscription per card (the original leaked one per state change),
* the DOM is patched in place, so CSS animations keep running,
* `data-entity="<entity_id>"` opens the more-info dialog on click, `data-navigate="/lovelace/<view>"` switches views,
* template variables `user` (logged-in user) and `config` (card configuration),
* full width in sections views, listed in the *Add card* dialog,
* template errors are shown in the card.

It is a drop-in replacement (same element name and options). Remove the original card first.

## Configuration options

| Key | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `title` | `string` | `false` | - | Title of a card |
| `content` | `string` | `true` | - | Content of a card |
| `ignore_line_breaks` | `boolean` | `false` | `false` | Disables changing line breaks to `</br>` tags |
| `do_not_parse` | `boolean` | `false` | `false` | Disables template parsing |
| `always_update` | `boolean` | `false` | `false` | Accepted for compatibility, no effect |
| `picture_elements_mode` | `boolean` | `false` | `false` | Enables picture-elements mode |
| `entities` | `list` | `false` | `[]` | Accepted for compatibility, no effect |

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

## Hints
* To use mdi icon follow example: `<ha-icon icon="mdi:weather-sunny"></ha-icon>`.
* If content does not contain any template use flag `do_not_parse: true` to increase performance.
* `entities` and `always_update` are not needed any more: Home Assistant refreshes the card whenever an entity used in the template changes.
* Add `data-entity="<entity_id>"` to an element to open the more-info dialog on click, or `data-navigate="/lovelace/<view>"` to switch views.
* To check if your content is correct without changing configuration use *Developer tools*.
* To use this card as an element of picture-elements card use `picture_elements_mode` parameter.
