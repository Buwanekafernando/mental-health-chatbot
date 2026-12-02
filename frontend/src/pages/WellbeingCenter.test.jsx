import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import WellbeingCenter from './WellbeingCenter';

describe('Well-being Center', () => {
  it('renders predefined support categories and a clear scope statement', () => {
    render(<WellbeingCenter />);
    expect(screen.getByText('Take regular breaks')).toBeInTheDocument();
    expect(screen.getByText('Have some water')).toBeInTheDocument();
    expect(screen.getByText('Progress over perfection')).toBeInTheDocument();
    expect(screen.getByText(/not a mental health treatment service/i)).toBeInTheDocument();
  });

  it('filters messages by their configured category', () => {
    render(<WellbeingCenter />);
    fireEvent.click(screen.getByRole('button', { name: 'Rest and sleep' }));
    expect(screen.getByText('Pause when tired')).toBeInTheDocument();
    expect(screen.queryByText('Take regular breaks')).not.toBeInTheDocument();
  });
});
