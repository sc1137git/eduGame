"""Offline integration check. Requires Python Playwright, Chromium and Node."""
import shutil
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

# Run the same physics at 90 Hz between rendered frames. No teleporting and
# no changes to the collision model, bonus, stage, time limit, or cargo state.
PILOT = """() => {
  const g = delivery;
  function move(steps, input={}, stop=null) {
    for(let i=0;i<steps;i++) {
      if(stop?.())return;
      g.move(1/90, {turn:0,right:0,forward:0,lift:0,...input});
      if(g.blocked)throw Error("Collision at "+g.pos.toArray());
    }
    if(stop)throw Error("Did not arrive at "+g.target.name);
  }
  window.leg = altitude => {
    $("aim").click();
    move(900,{lift:1},()=>g.pos.y >= altitude-.38);
    move(60);
    move(6200,{forward:1},()=>range(g.pos,g.target)<=2);
    move(120);
    move(900,{lift:-1},()=>g.pos.y < g.target.y+.48);
    move(420,g.guard?{lift:-1}:{});
  };
  window.spill = () => {
    move(900,{lift:1},()=>g.pos.y>29);
    move(60);
    move(270,{turn:1,forward:1});
  };
  window.expire = () => move(6500);
}"""


def check(page):
    js = page.evaluate
    press = page.keyboard.press

    def retry_page():
        page.reload()
        js(PILOT)

    def pickup(index):
        assert js("[delivery.index,screen]") == [index, "order"]
        press("Enter")
        assert js("screen") == "briefing"
        press("Enter")
        assert js("screen") == ""
        if index == 0:
            js("display()")
            start = js("camera.position.toArray()")
            press("v")
            js("display()")
            assert js("lens.mode==='fpv' && !drone.root.visible")
            press("b")
            js("display()")
            assert js("camera.getWorldDirection(new V()).y < -.999")
            press("b")
            press("v")
            js("display()")
            assert js("camera.position.toArray()") == start
            press("q")
            assert js("screen") == "map"
            press("q")
        js(f"leg({2.25 if index == 0 else 3.1 if index == 1 else 30})")
        assert js("delivery.phase") == "carry"

    def settle(outcome):
        js("animate(last+16)")
        assert js("screen") == "result"
        assert js("delivery.outcome") == outcome
        press("Enter")

    js(PILOT)
    for index in range(11):
        if index == 10:
            retry_page()
            assert js("logbook.checkpoint && delivery.coins===500")
            pickup(index)
            js("spill()")
            settle("spill")
            assert js("[delivery.points,delivery.coins]") == [970, 500]
            retry_page()
        pickup(index)
        js("leg(2)" if index < 2 else "leg(30)")
        settle("success")
        assert js("delivery.coins") == 50 * (index + 1)
    retry_page()
    assert js("logbook.cleared.size===10 && !logbook.checkpoint")
    assert js("[delivery.points,delivery.coins]") == [1070, 550]

    # Verify every guard alternative including both double-order tickets.
    for index in (0, 1, 2, 3, 8, 9, 10):
        if index != 10:
            press(str((index + 1) % 10))
        pickup(index)
        press("g")
        assert js("delivery.guard")
        js("leg(30)")
        settle("success")
    press("8")
    pickup(7)
    press("g")
    assert not js("delivery.guard")
    js("expire()")
    settle("cold")
    assert js("[delivery.index,delivery.points,delivery.coins]") == [7, 1740, 900]


def main():
    html = subprocess.check_output(["node", "tools/export-campus.cjs"], cwd=ROOT)
    url = "http://localhost:3000/"
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader"],
        )
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("window.requestAnimationFrame=()=>1")
        page.route(url, lambda route: route.fulfill(body=html, content_type="text/html; charset=utf-8"))
        page.goto(url)
        check(page)
        assert not errors, errors
        browser.close()
        print("PASS: 11 direct, 7 guard, spill/retry, cold, camera, map, saved progress")


if __name__ == "__main__":
    main()
