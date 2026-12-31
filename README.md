# Ridgeline

[![CI](https://github.com/Sai-sys-cmd/ridgeline/actions/workflows/ci.yml/badge.svg)](https://github.com/Sai-sys-cmd/ridgeline/actions/workflows/ci.yml)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)
![HTML](https://img.shields.io/badge/HTML-E34F26?style=flat&logo=html5&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-663399?style=flat&logo=css&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?style=flat&logo=githubpages&logoColor=white)

The week's weather, drawn as a mountain range. Every ridge is one day. It climbs as the day warms up, its color is the temperature, and rain and snow fall on the hours they're due. The sky above it moves with the real wind.

**Try it: [sai-sys-cmd.github.io/ridgeline](https://sai-sys-cmd.github.io/ridgeline/)**

![Sydney's week playing. The sun crosses the sky, the wind curls over the ridges, and a 36 degree morning drops off a cliff when a cold front arrives](screenshots/week.webp)

## What it does

**The mountains**
- Seven days, hour by hour, midnight to midnight
- Point anywhere along a ridge to see that hour. Click another ridge to switch days
- The colors are tied to real temperatures, so a cold city looks cold and a hot one looks hot
- The sky goes from night to dusk to day as you move through the hours, using that city's real sunrise and sunset

**The sky**
- Wind blows across the scene in the direction and strength of the forecast, and the clouds and trees go with it
- As much cloud as the forecast says, with rain, snow, fog and lightning when they're due
- The moon is in its real phase
- Press **Play the week** to watch all seven days go by in under a minute

**Under the mountains**
- Daylight, sky, chance of rain or snow, and wind, all lined up with the ridge above
- What it's like right now, with every reading drawn from its real number: turbines that turn with the wind, water that stands at the humidity, and hills that fade out at the distance you can see
- What the number actually means, next to it
- Plain sentences like "Rain from 5 pm into the night" instead of making you work it out

**Getting around**
- Search that shows you which London you're picking
- Save cities and each one gets a small live view with its own sky, weather and ridge
- The hottest, coldest, windiest and wettest of 36 cities around the world, right now
- Every city has its own link, so you can send someone the forecast
- Celsius or Fahrenheit, and it remembers which
- Works on phones and from the keyboard
- The animation turns off with a button at the bottom of the page, and starts off if your system asks for reduced motion

| Key | What happens |
|---|---|
| `←` `→` | One hour back or forward |
| `Page Up` `Page Down` | One day back or forward |
| `Home` `End` | Start or end of the day |
| `Esc` | Back to now |

Those work once the hourly rows are focused, press `Tab` to get there.

## Screenshots

**A hot morning in Sydney**
![Sydney's week with Wednesday picked, a ridge that climbs to 36 degrees and falls away by noon](screenshots/week.png)

**A wet week in Vancouver**
![Vancouver's week, with rain falling on most of the ridges and a bit of snow on Sunday](screenshots/rain.png)

**Right now in New York**
![Eight moving pictures: the sun coming up, wind turbines, UV, humidity as a water level, air quality over a city, the moon, visibility and pressure](screenshots/now.webp)

**Saved places, and the most extreme weather elsewhere**
![Four saved cities and four extremes, each a small view with its own sky and temperature ridge](screenshots/places.png)

**On a phone**

<img src="screenshots/phone.png" width="300" alt="The same Vancouver week on a phone">

## Running it locally

You need Python 3 to serve the files, or any other static file server. No API keys, nothing to install, no build step.

```bash
git clone https://github.com/Sai-sys-cmd/ridgeline.git
cd ridgeline
python3 -m http.server 8000
```

Open `http://localhost:8000`. Opening `index.html` directly won't work, browsers don't load JavaScript modules from a file.

**Tests** need Node 22+:

```bash
npm test
```

They cover the parts that are easy to get wrong: days when the clocks change, cities that are already on tomorrow, places where the sun doesn't rise, the phase of the moon, and what happens when the weather service is down. They also run on GitHub for every push.

## How it works

```
index.html       the page
css/style.css    how it looks
js/
  main.js        ties everything together
  api.js         talks to Open-Meteo
  forecast.js    turns the raw numbers into days and hours
  range.js       draws the mountains and puts the scene together
  sky.js         sun, moon, stars, clouds, rain, snow and lightning
  wind.js        the gusts
  trees.js       the trees
  random.js      randomness that comes out the same every time
  hours.js       the rows underneath
  readings.js    the panels for right now, and what they say
  pictures.js    the drawing in each panel
  places.js      the small views of saved places and other cities
  cities.js      the 36 cities, and which ones are most extreme
  stage.js       one clock for all the small pictures, only drawing what's on screen
  colors.js      temperature colors and how the sky looks
  words.js       turns numbers into sentences
  units.js       °C, °F, km/h, mph and clock times
  search.js      the search box
  storage.js     saved places and settings
test/            tests for all of that
```

There's no backend. The browser asks [Open-Meteo](https://open-meteo.com/) directly, which is free and doesn't need a key, so there's nothing secret to hide on a server.

## Good to know

- Ridges show the shape of each day, not which day is warmest overall. That's what the color and the numbers are for
- The first city is a guess from your time zone. It only asks for your location if you press the button, and then rounds it to about a kilometre
- Saved places stay in your browser
- The other cities load when you scroll down to them and are remembered for ten minutes, to go easy on the free weather service
- Open-Meteo is free for non-commercial use

## Where it came from

This was the first project I ever made, back in December 2024: one search box, one city and one bar chart that put degrees, percent and wind speed on the same axis. The original is still in the commit history.

## Built with

HTML, CSS and JavaScript, no frameworks or libraries. Weather from [Open-Meteo](https://open-meteo.com/), city search from [GeoNames](https://www.geonames.org/), set in [National Park](https://fonts.google.com/specimen/National+Park). Hosted on GitHub Pages.

Built with help from [Claude Code](https://claude.com/claude-code).
