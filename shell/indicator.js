import GObject from 'gi://GObject';

import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {HotspotToggle} from './hotspotToggle.js';

export const HotspotIndicator = GObject.registerClass(
class HotspotIndicator extends QuickSettings.SystemIndicator {
    constructor(extension) {
        super();

        this.hotspotToggle = new HotspotToggle(extension);
        this.quickSettingsItems.push(this.hotspotToggle);
    }

    destroy() {
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

