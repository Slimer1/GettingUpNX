"""Writes the game-icons.net SVGs the UI uses (CC BY 3.0). Usage: fetch_icons.py <@iconify-json/game-icons/icons.json>"""
import json,sys,re,glob,os
d=json.load(open(sys.argv[1])); src=''.join(open(f).read() for f in glob.glob('src/**/*.gd',recursive=True)); names=set(re.findall(r'"([a-z]+(?:-[a-z]+)*)"',src)); extra="village hood quill-ink cog pause-button play-button fast-forward-button conversation knapsack person crown save hourglass skull-crossed-bones hearts shield crossed-swords castle scroll-unfurled campfire position-marker treasure-map exit-door anvil barracks beer-stein magnifying-glass return-arrow check-mark cancel black-flag white-flag round-star armor-upgrade visored-helm gauntlet leg-armor cape sword-brandish round-shield medal banner stopwatch eye-target health-normal death-skull walking-boot sun moon wheat two-coins laurels chat-bubble strong upgrade".split()
os.makedirs('assets/icons',exist_ok=True); n=0
for k in sorted(names|set(extra)):
    if k in d['icons'] and (k in extra or '"'+k+'"' in src) :
        open(f'assets/icons/{k}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 512 512">'+d['icons'][k]['body'].replace('currentColor','#fff')+'</svg>'); n+=1
    elif k in extra or '-' in k: print('missing',k)
print(n)
