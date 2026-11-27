import GObject from 'gi://GObject';

import * as QuickSettings from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {HotspotToggle} from './hotspotToggle.js';

export const HotspotIndicator = GObject.registerClass(
class HotspotIndicator extends QuickSettings.SystemIndicator {
    constructor(extension) {
        super();

        this._settings = extension.getSettings();
        this._indicator = this._addIndicator();
        this._indicator.icon_name = 'network-wireless-hotspot-symbolic';
        this._indicator.visible = false;

        this.hotspotToggle = new HotspotToggle(extension, this);
        this.quickSettingsItems.push(this.hotspotToggle);

        this._settingsChangedId = this._settings.connect(
            'changed::show-topbar-icon',
            () => this.syncIndicator()
        );
        this.syncIndicator();
    }

    syncIndicator() {
        const show = this._settings?.get_boolean('show-topbar-icon') ?? true;
        this._indicator.visible = Boolean(this.hotspotToggle?.checked && show);
    }

    destroy() {
        if (this._settings && this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
        }
        this._settings = null;
        this.quickSettingsItems.forEach(item => item.destroy());
        super.destroy();
    }
});

