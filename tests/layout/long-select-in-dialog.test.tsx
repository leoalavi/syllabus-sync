import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectTrigger, SelectValue } from '@/components/ui/select';

// A long unit name used to stretch the form past the dialog and cut off its
// buttons. Both rules are needed: either one alone still overflows.
describe('a long option inside a dialog', () => {
  it('cannot stretch the dialog', () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Add assignment</DialogTitle>
          <Select>
            <SelectTrigger aria-label="Unit">
              <SelectValue placeholder="COMP1350 - Introduction to Database Design and Management" />
            </SelectTrigger>
          </Select>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole('dialog')).toHaveClass('grid', 'grid-cols-[minmax(0,1fr)]');
    expect(screen.getByRole('combobox')).toHaveClass('max-w-full');
  });
});
