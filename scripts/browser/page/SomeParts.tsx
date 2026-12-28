import Checkbox from "../../../src/ui/controls/Checkbox";
import NumberField from "../../../src/ui/controls/NumberField";
import RadioGroup from "../../../src/ui/controls/Radio";
import Select from "../../../src/ui/controls/Select";
import Switch from "../../../src/ui/controls/Switch";
import PartMenu from "../../../src/ui/features/Workspace/PartMenu";

const none = () => {};
const CHOICES = [
  { value: "a", label: "Wedge" },
  { value: "b", label: "Hash" },
] as const;

/** The controls, each as it is on and off, a field, a card with the carried thing's shadow, and a bond's menu. */
export default function SomeParts() {
  return (
    <div style={{ position: "relative", width: 480, height: 640 }}>
      <Switch on label="On" onChange={none} />
      <Switch on={false} label="Off" onChange={none} />
      <Checkbox checked onChange={none}>
        Checked
      </Checkbox>
      <Checkbox checked={false} disabled onChange={none}>
        Not to be checked
      </Checkbox>
      <RadioGroup value="a" options={CHOICES} label="One of these" onChange={none} />
      <Select value="a" options={CHOICES} label="Choice" onChange={none} />
      <NumberField value={1.5} label="Number" onChange={none} />
      <div className="meno-fade-in rounded-md border border-gh-line shadow-lg" style={{ filter: "drop-shadow(var(--meno-lift))" }}>
        <code>C1CCCCC1</code> <i>R</i>
      </div>
      <PartMenu
        target={{ kind: "bond", id: 2, selection: "none", at: { x: 0, y: 0 }, x: 200, y: 10, within: { width: 480, height: 640 } }}
        onDelete={none}
        onCleanUp={none}
        onMake3d={none}
        onTurnOver={none}
        onCharge={none}
        onRadical={none}
        radical={false}
        onArrowStyle={none}
        onEditText={none}
        onRunStep={none}
        onStepOptions={none}
        onSaveAbbreviation={none}
        onSaveTemplate={none}
        clipboard={{ onCut: none, onCopy: none, onCopySmiles: none, onPaste: none, onSelectAll: none }}
        onClose={none}
        bondKind={{ current: "dashed", choose: none }}
      />
    </div>
  );
}
