import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {HotspotIndicator} from './shell/indicator.js';
import {HotspotTopBarButton} from './shell/topBarIndicator.js';

export default class HotspotRouterExtension extends Extension {
    enable() {
        this._indicator = new HotspotIndicator(this);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);

        this._topBarButton = new HotspotTopBarButton(this, this._indicator.hotspotToggle);
        Main.panel.addToStatusArea(this.uuid, this._topBarButton, 0, 'right');
    }

    disable() {
        this._topBarButton?.destroy();
        this._topBarButton = null;

        this._indicator?.destroy();
        this._indicator = null;
    }
}
